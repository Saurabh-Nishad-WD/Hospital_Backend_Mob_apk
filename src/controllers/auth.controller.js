const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES, OWNER_TYPES } = require('../constants/enums');
const {
  User,
  CustomerProfile,
  OwnerProfile,
  DriverProfile,
  Ambulance,
} = require('../models');
const otpService = require('../services/otp.service');

const signTokens = async (user) => {
  const payload = { sub: user._id.toString(), role: user.role };
  const accessToken = jwt.sign(payload, env.jwt.secret, {
    expiresIn: env.jwt.expiresIn,
  });
  const refreshToken = jwt.sign(payload, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
  });

  user.refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  user.lastLoginAt = new Date();
  await user.save();

  return { accessToken, refreshToken };
};

const buildRoleProfilePayload = async (user) => {
  if (user.role === ROLES.CUSTOMER) {
    return CustomerProfile.findOne({ user: user._id });
  }
  if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(user.role)) {
    return OwnerProfile.findOne({ user: user._id });
  }
  if (user.role === ROLES.DRIVER) {
    return DriverProfile.findOne({ user: user._id }).populate('assignedAmbulance');
  }
  return null;
};

const register = asyncHandler(async (req, res) => {
  const {
    name,
    phone,
    email,
    password,
    role,
    businessName,
    registrationNumber,
    licenseNumber,
    ambulanceType,
    vehicleRegistrationNumber,
  } = req.body;

  const existingPhone = await User.findOne({ phone });
  if (existingPhone) {
    throw new ApiError(409, 'Phone number is already registered.');
  }

  if (email) {
    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      throw new ApiError(409, 'Email address is already registered.');
    }
  }

  const user = new User({
    name,
    phone,
    email: email ? email.toLowerCase() : undefined,
    role,
  });
  await user.setPassword(password);
  await user.save();

  let profile = null;
  if (role === ROLES.CUSTOMER) {
    profile = await CustomerProfile.create({ user: user._id });
  } else if (role === ROLES.SINGLE_OWNER || role === ROLES.FLEET_OWNER) {
    const ownerType = role === ROLES.SINGLE_OWNER ? OWNER_TYPES.SINGLE : OWNER_TYPES.FLEET;
    profile = await OwnerProfile.create({
      user: user._id,
      ownerType,
      businessName: businessName || name,
      registrationNumber: registrationNumber || '',
    });

    if (role === ROLES.SINGLE_OWNER && vehicleRegistrationNumber) {
      await Ambulance.create({
        owner: profile._id,
        registrationNumber: vehicleRegistrationNumber.toUpperCase(),
        ambulanceType: ambulanceType || 'BLS',
      });
    }
  } else if (role === ROLES.DRIVER) {
    profile = await DriverProfile.create({
      user: user._id,
      licenseNumber: licenseNumber ? licenseNumber.toUpperCase() : '',
    });
  }

  const tokens = await signTokens(user);

  return ApiResponse.created(res, {
    message: 'Registration successful.',
    data: {
      user,
      profile,
      ...tokens,
    },
  });
});

const loginWithPassword = asyncHandler(async (req, res) => {
  const { identifier, password, role } = req.body;

  const query = identifier.includes('@')
    ? { email: identifier.toLowerCase() }
    : { phone: identifier };

  const user = await User.findOne(query).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid credentials.');
  }
  if (role && user.role !== role) {
    throw new ApiError(403, `Account does not belong to role ${role}.`);
  }
  if (!user.isActive || user.isSuspended) {
    throw new ApiError(403, 'Account is suspended or deactivated.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid credentials.');
  }

  const tokens = await signTokens(user);
  const profile = await buildRoleProfilePayload(user);

  return ApiResponse.success(res, {
    message: 'Login successful.',
    data: {
      user,
      profile,
      ...tokens,
    },
  });
});

const loginWithOtp = asyncHandler(async (req, res) => {
  const { phone, otp } = req.body;
  const user = await User.findOne({ phone });
  if (!user) {
    throw new ApiError(404, 'No account found with this phone number.');
  }
  if (!user.isActive || user.isSuspended) {
    throw new ApiError(403, 'Account is suspended or deactivated.');
  }

  await otpService.verifyOtp({
    identifier: phone,
    purpose: 'auth_login',
    otp,
  });

  user.isPhoneVerified = true;
  const tokens = await signTokens(user);
  const profile = await buildRoleProfilePayload(user);

  return ApiResponse.success(res, {
    message: 'OTP login successful.',
    data: {
      user,
      profile,
      ...tokens,
    },
  });
});

const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken: incomingToken } = req.body;
  let decoded;
  try {
    decoded = jwt.verify(incomingToken, env.jwt.refreshSecret);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }

  const user = await User.findById(decoded.sub).select('+refreshTokenHash');
  if (!user || !user.refreshTokenHash) {
    throw new ApiError(401, 'Refresh session not found.');
  }

  const isValid = await bcrypt.compare(incomingToken, user.refreshTokenHash);
  if (!isValid) {
    throw new ApiError(401, 'Refresh token revoked or mismatched.');
  }

  const tokens = await signTokens(user);
  return ApiResponse.success(res, {
    message: 'Token refreshed successfully.',
    data: tokens,
  });
});

const getMe = asyncHandler(async (req, res) => {
  const profile = await buildRoleProfilePayload(req.user);
  return ApiResponse.success(res, {
    message: 'Authenticated user profile fetched.',
    data: {
      user: req.user,
      profile,
    },
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect.');
  }

  await user.setPassword(newPassword);
  await user.save();

  return ApiResponse.success(res, {
    message: 'Password updated successfully.',
  });
});

const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $unset: { refreshTokenHash: 1 } });
  return ApiResponse.success(res, { message: 'Logged out successfully.' });
});

module.exports = {
  register,
  loginWithPassword,
  loginWithOtp,
  refreshToken,
  getMe,
  changePassword,
  logout,
};
