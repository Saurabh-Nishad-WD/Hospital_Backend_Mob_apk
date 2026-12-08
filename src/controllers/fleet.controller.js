const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants/enums');
const { getOwnerProfileForUser } = require('../utils/access');
const { User, DriverProfile, Ambulance, Hospital } = require('../models');

const addFleetDriver = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const { name, phone, email, password, licenseNumber, licenseExpiry, hospitalId } = req.body;

  if (!name || !phone || !password || !licenseNumber) {
    throw new ApiError(422, 'name, phone, password, and licenseNumber are required.');
  }

  const existing = await User.findOne({ phone });
  if (existing) {
    throw new ApiError(409, 'Phone number is already registered.');
  }

  if (hospitalId) {
    const hospital = await Hospital.findOne({ _id: hospitalId, owner: owner._id });
    if (!hospital) {
      throw new ApiError(404, 'Hospital not found for this fleet owner.');
    }
  }

  const user = new User({
    name,
    phone,
    email: email ? email.toLowerCase() : undefined,
    role: ROLES.DRIVER,
  });
  await user.setPassword(password);
  await user.save();

  const driver = await DriverProfile.create({
    user: user._id,
    owner: owner._id,
    hospital: hospitalId || null,
    licenseNumber: licenseNumber.toUpperCase(),
    licenseExpiry: licenseExpiry ? new Date(licenseExpiry) : undefined,
  });

  const populated = await DriverProfile.findById(driver._id).populate('user');
  return ApiResponse.created(res, {
    message: 'Driver registered under fleet.',
    data: populated,
  });
});

const getFleetDrivers = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const drivers = await DriverProfile.find({ owner: owner._id })
    .populate('user', 'name phone email isActive isSuspended')
    .populate('assignedAmbulance', 'registrationNumber ambulanceType availabilityStatus')
    .populate('hospital', 'name')
    .sort({ createdAt: -1 });

  return ApiResponse.success(res, {
    message: 'Fleet drivers fetched.',
    data: drivers,
  });
});

const assignDriverToAmbulance = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const { driverId, ambulanceId } = req.body;

  if (!driverId || !ambulanceId) {
    throw new ApiError(422, 'driverId and ambulanceId are required.');
  }

  const [driver, ambulance] = await Promise.all([
    DriverProfile.findOne({ _id: driverId, owner: owner._id }),
    Ambulance.findOne({ _id: ambulanceId, owner: owner._id }),
  ]);

  if (!driver) {
    throw new ApiError(404, 'Driver not found in your fleet.');
  }
  if (!ambulance) {
    throw new ApiError(404, 'Ambulance not found in your fleet.');
  }

  // Unlink previous assignments cleanly
  if (driver.assignedAmbulance && driver.assignedAmbulance.toString() !== ambulance._id.toString()) {
    await Ambulance.findByIdAndUpdate(driver.assignedAmbulance, { assignedDriver: null });
  }
  if (ambulance.assignedDriver && ambulance.assignedDriver.toString() !== driver._id.toString()) {
    await DriverProfile.findByIdAndUpdate(ambulance.assignedDriver, { assignedAmbulance: null });
  }

  driver.assignedAmbulance = ambulance._id;
  ambulance.assignedDriver = driver._id;

  await Promise.all([driver.save(), ambulance.save()]);

  return ApiResponse.success(res, {
    message: 'Driver assigned to ambulance successfully.',
    data: {
      driverId: driver._id,
      ambulanceId: ambulance._id,
      registrationNumber: ambulance.registrationNumber,
    },
  });
});

const unassignDriverFromAmbulance = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const ambulance = await Ambulance.findOne({ _id: req.params.ambulanceId, owner: owner._id });
  if (!ambulance) {
    throw new ApiError(404, 'Ambulance not found in your fleet.');
  }

  if (ambulance.assignedDriver) {
    await DriverProfile.findByIdAndUpdate(ambulance.assignedDriver, { assignedAmbulance: null });
    ambulance.assignedDriver = null;
    await ambulance.save();
  }

  return ApiResponse.success(res, {
    message: 'Driver unassigned from ambulance.',
    data: ambulance,
  });
});

const getFleetOverview = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const [ambulances, drivers, hospitals] = await Promise.all([
    Ambulance.find({ owner: owner._id }).populate({
      path: 'assignedDriver',
      populate: { path: 'user', select: 'name phone' },
    }),
    DriverProfile.find({ owner: owner._id }).populate('user', 'name phone'),
    Hospital.find({ owner: owner._id }),
  ]);

  return ApiResponse.success(res, {
    message: 'Fleet overview fetched.',
    data: {
      counts: {
        ambulances: ambulances.length,
        availableAmbulances: ambulances.filter((a) => a.availabilityStatus === 'available').length,
        drivers: drivers.length,
        onlineDrivers: drivers.filter((d) => d.isOnline).length,
        hospitals: hospitals.length,
      },
      ambulances,
      drivers,
      hospitals,
    },
  });
});

module.exports = {
  addFleetDriver,
  getFleetDrivers,
  assignDriverToAmbulance,
  unassignDriverFromAmbulance,
  getFleetOverview,
};
