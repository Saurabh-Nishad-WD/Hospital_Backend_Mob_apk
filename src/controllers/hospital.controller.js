const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnerProfileForUser } = require('../utils/access');
const { Hospital, Ambulance } = require('../models');

const registerHospital = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const {
    name,
    registrationNumber,
    hospitalType,
    phone,
    email,
    address,
    lat,
    lng,
    specialties,
    emergencyBeds,
    is24x7,
  } = req.body;

  if (!name || !registrationNumber || !phone || !address || lat === undefined || lng === undefined) {
    throw new ApiError(
      422,
      'name, registrationNumber, phone, address, lat, and lng are required.'
    );
  }

  const hospital = await Hospital.create({
    owner: owner._id,
    name,
    registrationNumber,
    hospitalType: hospitalType || 'private',
    phone,
    email: email || '',
    address,
    location: {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
    },
    specialties: specialties || [],
    emergencyBeds: emergencyBeds || 0,
    is24x7: is24x7 !== undefined ? is24x7 : true,
  });

  return ApiResponse.created(res, {
    message: 'Hospital registered successfully. Pending admin verification.',
    data: hospital,
  });
});

const getMyHospitals = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const hospitals = await Hospital.find({ owner: owner._id }).sort({ createdAt: -1 });
  return ApiResponse.success(res, {
    message: 'Owner hospitals fetched.',
    data: hospitals,
  });
});

const updateHospital = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const hospital = await Hospital.findOne({ _id: req.params.id, owner: owner._id });
  if (!hospital) {
    throw new ApiError(404, 'Hospital not found for this owner.');
  }

  const allowed = ['name', 'phone', 'email', 'address', 'specialties', 'emergencyBeds', 'is24x7'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      hospital[key] = req.body[key];
    }
  }
  if (req.body.lat !== undefined && req.body.lng !== undefined) {
    hospital.location = {
      type: 'Point',
      coordinates: [Number(req.body.lng), Number(req.body.lat)],
    };
  }

  await hospital.save();
  return ApiResponse.success(res, {
    message: 'Hospital updated successfully.',
    data: hospital,
  });
});

const listNearbyHospitals = asyncHandler(async (req, res) => {
  const { lat, lng, radiusKm = 25 } = req.query;

  if (lat !== undefined && lng !== undefined) {
    const hospitals = await Hospital.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
          distanceField: 'distanceMeters',
          maxDistance: Number(radiusKm) * 1000,
          spherical: true,
          query: { isActive: true, verificationStatus: 'approved' },
        },
      },
      { $limit: 30 },
    ]);

    return ApiResponse.success(res, {
      message: 'Nearby verified hospitals fetched.',
      data: hospitals,
    });
  }

  const hospitals = await Hospital.find({ isActive: true, verificationStatus: 'approved' })
    .sort({ createdAt: -1 })
    .limit(50);

  return ApiResponse.success(res, {
    message: 'Verified hospitals fetched.',
    data: hospitals,
  });
});

const getHospitalAmbulances = asyncHandler(async (req, res) => {
  const ambulances = await Ambulance.find({
    hospital: req.params.id,
    isActive: true,
  }).populate({
    path: 'assignedDriver',
    populate: { path: 'user', select: 'name phone' },
  });

  return ApiResponse.success(res, {
    message: 'Hospital ambulances fetched.',
    data: ambulances,
  });
});

module.exports = {
  registerHospital,
  getMyHospitals,
  updateHospital,
  listNearbyHospitals,
  getHospitalAmbulances,
};
