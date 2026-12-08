const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { User } = require('../models');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required. Bearer token missing.');
  }

  const token = authHeader.slice(7).trim();
  let decoded;
  try {
    decoded = jwt.verify(token, env.jwt.secret);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired access token.');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'User associated with token no longer exists.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated.');
  }
  if (user.isSuspended) {
    throw new ApiError(
      403,
      `Account is suspended${user.suspensionReason ? `: ${user.suspensionReason}` : '.'}`
    );
  }

  req.user = user;
  next();
});

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(403, `Access denied. Required role(s): ${allowedRoles.join(', ')}`)
    );
  }
  return next();
};

module.exports = { authenticate, authorize };
