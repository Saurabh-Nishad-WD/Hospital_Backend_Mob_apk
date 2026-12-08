const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const { getDriverProfileForUser } = require('../utils/access');
const { uploadFile } = require('../services/storage.service');
const { DriverProfile, Ambulance, Booking, Payment, User } = require('../models');

const getProfile = asyncHandler(async (req, res) => {
  const driver = await DriverProfile.findOne({ user: req.user._id })
    .populate('user')
    .populate('assignedAmbulance')
    .populate('owner', 'businessName ownerType');

  if (!driver) {
    throw new ApiError(404, 'Driver profile not found.');
  }

  return ApiResponse.success(res, {
    message: 'Driver profile fetched.',
    data: driver,
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const { name, email, licenseNumber, licenseExpiry, aadhaarNumber } = req.body;

  if (name || email) {
    await User.findByIdAndUpdate(req.user._id, {
      ...(name ? { name } : {}),
      ...(email ? { email: email.toLowerCase() } : {}),
    });
  }

  if (licenseNumber !== undefined) driver.licenseNumber = licenseNumber.toUpperCase();
  if (licenseExpiry !== undefined) driver.licenseExpiry = new Date(licenseExpiry);
  if (aadhaarNumber !== undefined) driver.aadhaarNumber = aadhaarNumber;

  await driver.save();
  const populated = await DriverProfile.findById(driver._id)
    .populate('user')
    .populate('assignedAmbulance');

  return ApiResponse.success(res, {
    message: 'Driver profile updated.',
    data: populated,
  });
});

const uploadLicense = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const files = req.files || {};

  if (files.license && files.license[0]) {
    const uploaded = await uploadFile(files.license[0], `doctor_adda/drivers/${driver._id}`);
    driver.licenseDocumentUrl = uploaded.url;
  } else if (req.file) {
    const uploaded = await uploadFile(req.file, `doctor_adda/drivers/${driver._id}`);
    driver.licenseDocumentUrl = uploaded.url;
  } else if (req.body.licenseDocumentUrl) {
    driver.licenseDocumentUrl = req.body.licenseDocumentUrl;
  }

  if (files.policeVerification && files.policeVerification[0]) {
    const uploadedPv = await uploadFile(
      files.policeVerification[0],
      `doctor_adda/drivers/${driver._id}`
    );
    driver.policeVerificationUrl = uploadedPv.url;
  }

  if (req.body.licenseNumber) {
    driver.licenseNumber = req.body.licenseNumber.toUpperCase();
  }
  if (req.body.licenseExpiry) {
    driver.licenseExpiry = new Date(req.body.licenseExpiry);
  }

  if (driver.verificationStatus === 'rejected') {
    driver.verificationStatus = 'pending';
  }
  await driver.save();

  return ApiResponse.success(res, {
    message: 'Driver license documents uploaded.',
    data: {
      licenseNumber: driver.licenseNumber,
      licenseExpiry: driver.licenseExpiry,
      licenseDocumentUrl: driver.licenseDocumentUrl,
      policeVerificationUrl: driver.policeVerificationUrl,
      verificationStatus: driver.verificationStatus,
    },
  });
});

const toggleOnlineStatus = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const { isOnline, lat, lng } = req.body;

  if (driver.verificationStatus !== 'approved') {
    throw new ApiError(403, 'Driver must be verified by admin before going online.');
  }

  const nextOnline = typeof isOnline === 'boolean' ? isOnline : !driver.isOnline;
  driver.isOnline = nextOnline;
  driver.dutyStatus = nextOnline ? 'available' : 'offline';

  if (lat !== undefined && lng !== undefined) {
    driver.currentLocation = {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
    };
    driver.lastLocationAt = new Date();
  }

  await driver.save();

  if (driver.assignedAmbulance) {
    await Ambulance.findByIdAndUpdate(driver.assignedAmbulance, {
      isOnline: nextOnline,
      availabilityStatus: nextOnline ? 'available' : 'offline',
      ...(lat !== undefined && lng !== undefined
        ? {
            currentLocation: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
            lastLocationAt: new Date(),
          }
        : {}),
    });
  }

  return ApiResponse.success(res, {
    message: `Driver is now ${nextOnline ? 'online' : 'offline'}.`,
    data: {
      isOnline: driver.isOnline,
      dutyStatus: driver.dutyStatus,
      assignedAmbulance: driver.assignedAmbulance,
    },
  });
});

const getTripHistory = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const { page, limit, skip } = getPagination(req.query);
  const filter = { driver: driver._id };
  if (req.query.status) {
    filter.status = req.query.status;
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('customer', 'name phone')
      .populate('ambulance', 'registrationNumber ambulanceType'),
    Booking.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Driver trip history fetched.',
    data: bookings,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const getEarningsHistory = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const { page, limit, skip } = getPagination(req.query);

  const completedBookings = await Booking.find({
    driver: driver._id,
    status: 'Completed',
  }).select('_id bookingCode fareBreakdown tripCompletedAt paymentStatus paymentMethod');

  const bookingIds = completedBookings.map((b) => b._id);

  const [payments, total] = await Promise.all([
    Payment.find({ booking: { $in: bookingIds } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('booking', 'bookingCode pickup.address destination.address tripCompletedAt'),
    Payment.countDocuments({ booking: { $in: bookingIds } }),
  ]);

  const totalTripValue = completedBookings.reduce(
    (sum, b) => sum + (b.fareBreakdown?.totalFare || 0),
    0
  );

  return ApiResponse.success(res, {
    message: 'Driver earnings and payment history fetched.',
    data: {
      summary: {
        totalTrips: driver.totalTrips,
        totalEarnings: driver.totalEarnings,
        totalTripValue,
        ratingAvg: driver.ratingAvg,
      },
      payments,
    },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

module.exports = {
  getProfile,
  updateProfile,
  uploadLicense,
  toggleOnlineStatus,
  getTripHistory,
  getEarningsHistory,
};
