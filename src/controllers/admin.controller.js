const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const { ROLES } = require('../constants/enums');
const { notifyUser } = require('../services/notification.service');
const {
  User,
  OwnerProfile,
  Ambulance,
  DriverProfile,
  Hospital,
  Booking,
  Payment,
  PlatformSetting,
  AuditLog,
} = require('../models');

const logAdminAction = async (req, action, targetType, targetId, details = {}) => {
  await AuditLog.create({
    actor: req.user._id,
    action,
    targetType,
    targetId: String(targetId),
    details,
    ipAddress: req.ip || '',
  });
};

const listCustomers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { role: ROLES.CUSTOMER };
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  return ApiResponse.success(res, {
    message: 'Customers fetched.',
    data: users,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const listOwners = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
  if (req.query.ownerType) filter.ownerType = req.query.ownerType;

  const [owners, total] = await Promise.all([
    OwnerProfile.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name phone email isActive isSuspended'),
    OwnerProfile.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Owners fetched.',
    data: owners,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const verifyOwner = asyncHandler(async (req, res) => {
  const owner = await OwnerProfile.findById(req.params.id);
  if (!owner) throw new ApiError(404, 'Owner profile not found.');

  owner.verificationStatus = req.body.status;
  owner.verificationRemarks = req.body.remarks || '';
  owner.verifiedBy = req.user._id;
  owner.verifiedAt = new Date();
  await owner.save();

  await logAdminAction(req, 'VERIFY_OWNER', 'OwnerProfile', owner._id, req.body);
  await notifyUser({
    userId: owner.user,
    title: 'Owner Verification Update',
    body: `Your owner account verification status is now: ${owner.verificationStatus}.`,
    type: 'verification_update',
    data: { status: owner.verificationStatus, remarks: owner.verificationRemarks },
  });

  return ApiResponse.success(res, {
    message: `Owner verification updated to ${owner.verificationStatus}.`,
    data: owner,
  });
});

const listAmbulances = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
  if (req.query.ambulanceType) filter.ambulanceType = req.query.ambulanceType;

  const [ambulances, total] = await Promise.all([
    Ambulance.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('owner', 'businessName ownerType')
      .populate('hospital', 'name'),
    Ambulance.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Ambulances fetched.',
    data: ambulances,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const verifyAmbulance = asyncHandler(async (req, res) => {
  const ambulance = await Ambulance.findById(req.params.id).populate('owner');
  if (!ambulance) throw new ApiError(404, 'Ambulance not found.');

  ambulance.verificationStatus = req.body.status;
  ambulance.verificationRemarks = req.body.remarks || '';
  ambulance.verifiedBy = req.user._id;
  ambulance.verifiedAt = new Date();
  if (req.body.status === 'approved') {
    ambulance.documents.rc.status = 'approved';
    ambulance.documents.insurance.status = 'approved';
    ambulance.documents.permit.status = 'approved';
  }
  await ambulance.save();

  await logAdminAction(req, 'VERIFY_AMBULANCE', 'Ambulance', ambulance._id, req.body);
  if (ambulance.owner?.user) {
    await notifyUser({
      userId: ambulance.owner.user,
      title: 'Ambulance Verification Update',
      body: `Ambulance ${ambulance.registrationNumber} status: ${ambulance.verificationStatus}.`,
      type: 'verification_update',
      data: { ambulanceId: ambulance._id, status: ambulance.verificationStatus },
    });
  }

  return ApiResponse.success(res, {
    message: `Ambulance verification updated to ${ambulance.verificationStatus}.`,
    data: ambulance,
  });
});

const listDrivers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;

  const [drivers, total] = await Promise.all([
    DriverProfile.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name phone email isActive isSuspended')
      .populate('assignedAmbulance', 'registrationNumber ambulanceType'),
    DriverProfile.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Drivers fetched.',
    data: drivers,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const verifyDriver = asyncHandler(async (req, res) => {
  const driver = await DriverProfile.findById(req.params.id);
  if (!driver) throw new ApiError(404, 'Driver profile not found.');

  driver.verificationStatus = req.body.status;
  driver.verificationRemarks = req.body.remarks || '';
  driver.verifiedBy = req.user._id;
  driver.verifiedAt = new Date();
  await driver.save();

  await logAdminAction(req, 'VERIFY_DRIVER', 'DriverProfile', driver._id, req.body);
  await notifyUser({
    userId: driver.user,
    title: 'Driver Verification Update',
    body: `Your driver license verification status is now: ${driver.verificationStatus}.`,
    type: 'verification_update',
    data: { status: driver.verificationStatus },
  });

  return ApiResponse.success(res, {
    message: `Driver verification updated to ${driver.verificationStatus}.`,
    data: driver,
  });
});

const listHospitals = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;

  const [hospitals, total] = await Promise.all([
    Hospital.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('owner', 'businessName'),
    Hospital.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Hospitals fetched.',
    data: hospitals,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const verifyHospital = asyncHandler(async (req, res) => {
  const hospital = await Hospital.findById(req.params.id).populate('owner');
  if (!hospital) throw new ApiError(404, 'Hospital not found.');

  hospital.verificationStatus = req.body.status;
  hospital.verificationRemarks = req.body.remarks || '';
  hospital.verifiedBy = req.user._id;
  hospital.verifiedAt = new Date();
  await hospital.save();

  await logAdminAction(req, 'VERIFY_HOSPITAL', 'Hospital', hospital._id, req.body);
  if (hospital.owner?.user) {
    await notifyUser({
      userId: hospital.owner.user,
      title: 'Hospital Verification Update',
      body: `Hospital "${hospital.name}" verification status: ${hospital.verificationStatus}.`,
      type: 'verification_update',
      data: { hospitalId: hospital._id, status: hospital.verificationStatus },
    });
  }

  return ApiResponse.success(res, {
    message: `Hospital verification updated to ${hospital.verificationStatus}.`,
    data: hospital,
  });
});

const listAllBookings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.ambulanceType) filter.ambulanceType = req.query.ambulanceType;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('customer', 'name phone')
      .populate('ambulance', 'registrationNumber ambulanceType')
      .populate({ path: 'driver', populate: { path: 'user', select: 'name phone' } }),
    Booking.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'All platform bookings fetched.',
    data: bookings,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const listAllPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('booking', 'bookingCode status')
      .populate('customer', 'name phone'),
    Payment.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'All platform payments fetched.',
    data: payments,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const toggleSuspendUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) throw new ApiError(404, 'User not found.');
  if (user.role === ROLES.ADMIN) {
    throw new ApiError(400, 'Cannot suspend an admin account.');
  }

  user.isSuspended = req.body.isSuspended;
  user.suspensionReason = req.body.isSuspended ? req.body.reason || 'Suspended by admin' : '';
  user.suspendedAt = req.body.isSuspended ? new Date() : null;
  await user.save();

  await logAdminAction(req, 'SUSPEND_USER', 'User', user._id, req.body);

  return ApiResponse.success(res, {
    message: `User account ${user.isSuspended ? 'suspended' : 're-activated'}.`,
    data: user,
  });
});

const getPlatformSettings = asyncHandler(async (_req, res) => {
  const settings = await PlatformSetting.getGlobal();
  return ApiResponse.success(res, {
    message: 'Platform settings fetched.',
    data: settings,
  });
});

const updatePlatformSettings = asyncHandler(async (req, res) => {
  const settings = await PlatformSetting.getGlobal();
  const { defaultCommissionPercent, searchRadiusKm, cancellationFee, taxPercent, fareRates } =
    req.body;

  if (defaultCommissionPercent !== undefined) {
    settings.defaultCommissionPercent = defaultCommissionPercent;
  }
  if (searchRadiusKm !== undefined) settings.searchRadiusKm = searchRadiusKm;
  if (cancellationFee !== undefined) settings.cancellationFee = cancellationFee;
  if (taxPercent !== undefined) settings.taxPercent = taxPercent;
  if (fareRates !== undefined) settings.fareRates = { ...settings.fareRates, ...fareRates };
  settings.updatedBy = req.user._id;
  await settings.save();

  await logAdminAction(req, 'UPDATE_PLATFORM_SETTINGS', 'PlatformSetting', settings._id, req.body);

  return ApiResponse.success(res, {
    message: 'Platform settings updated.',
    data: settings,
  });
});

const generateReports = asyncHandler(async (_req, res) => {
  const [
    usersByRole,
    bookingsByStatus,
    bookingsByType,
    paymentTotals,
    pendingVerifications,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$ambulanceType', count: { $sum: 1 } } }]),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: null,
          totalVolume: { $sum: '$amount' },
          totalCommission: { $sum: '$platformCommissionAmount' },
          totalOwnerPayouts: { $sum: '$ownerEarningAmount' },
          paidTransactions: { $sum: 1 },
        },
      },
    ]),
    Promise.all([
      OwnerProfile.countDocuments({ verificationStatus: 'pending' }),
      Ambulance.countDocuments({ verificationStatus: 'pending' }),
      DriverProfile.countDocuments({ verificationStatus: 'pending' }),
      Hospital.countDocuments({ verificationStatus: 'pending' }),
    ]),
  ]);

  return ApiResponse.success(res, {
    message: 'Platform analytical report generated.',
    data: {
      usersByRole,
      bookingsByStatus,
      bookingsByType,
      financials: paymentTotals[0] || {
        totalVolume: 0,
        totalCommission: 0,
        totalOwnerPayouts: 0,
        paidTransactions: 0,
      },
      pendingVerifications: {
        owners: pendingVerifications[0],
        ambulances: pendingVerifications[1],
        drivers: pendingVerifications[2],
        hospitals: pendingVerifications[3],
      },
    },
  });
});

module.exports = {
  listCustomers,
  listOwners,
  verifyOwner,
  listAmbulances,
  verifyAmbulance,
  listDrivers,
  verifyDriver,
  listHospitals,
  verifyHospital,
  listAllBookings,
  listAllPayments,
  toggleSuspendUser,
  getPlatformSettings,
  updatePlatformSettings,
  generateReports,
};
