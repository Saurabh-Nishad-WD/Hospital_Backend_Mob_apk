const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES, OWNER_TYPES } = require('../constants/enums');
const { getOwnerProfileForUser } = require('../utils/access');
const { uploadFile } = require('../services/storage.service');
const { calculateRouteMetrics } = require('../services/maps.service');
const { calculateFareBreakdown } = require('../services/payment.service');
const { Ambulance, Hospital } = require('../models');

const registerAmbulance = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);

  if (owner.ownerType === OWNER_TYPES.SINGLE) {
    const existingCount = await Ambulance.countDocuments({ owner: owner._id, isActive: true });
    if (existingCount >= 1) {
      throw new ApiError(
        400,
        'Single ambulance owner can only register one active ambulance. Upgrade to Fleet owner for multiple vehicles.'
      );
    }
  }

  const {
    registrationNumber,
    ambulanceType,
    hospitalId,
    vehicleMake,
    vehicleModel,
    vehicleYear,
    equipmentList,
    baseFare,
    perKmRate,
    perMinRate,
    rcNumber,
    insurancePolicyNumber,
    permitNumber,
    lat,
    lng,
  } = req.body;

  if (hospitalId) {
    const hospital = await Hospital.findOne({ _id: hospitalId, owner: owner._id });
    if (!hospital) {
      throw new ApiError(404, 'Hospital not found or does not belong to this owner.');
    }
  }

  const ambulance = await Ambulance.create({
    owner: owner._id,
    hospital: hospitalId || null,
    registrationNumber: registrationNumber.toUpperCase(),
    ambulanceType,
    vehicleMake: vehicleMake || '',
    vehicleModel: vehicleModel || '',
    vehicleYear,
    equipmentList: equipmentList || [],
    baseFare,
    perKmRate,
    perMinRate,
    documents: {
      rc: { number: rcNumber || '' },
      insurance: { number: insurancePolicyNumber || '' },
      permit: { number: permitNumber || '' },
    },
    ...(lat !== undefined && lng !== undefined
      ? { currentLocation: { type: 'Point', coordinates: [Number(lng), Number(lat)] } }
      : {}),
  });

  return ApiResponse.created(res, {
    message: 'Ambulance registered successfully. Pending admin verification.',
    data: ambulance,
  });
});

const getMyAmbulances = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const ambulances = await Ambulance.find({ owner: owner._id })
    .populate('hospital', 'name address')
    .populate({
      path: 'assignedDriver',
      populate: { path: 'user', select: 'name phone avatarUrl' },
    })
    .sort({ createdAt: -1 });

  return ApiResponse.success(res, {
    message: 'Owner ambulances fetched.',
    data: ambulances,
  });
});

const getAmbulanceById = asyncHandler(async (req, res) => {
  const ambulance = await Ambulance.findById(req.params.id)
    .populate('owner', 'businessName ownerType user')
    .populate('hospital', 'name address phone')
    .populate({
      path: 'assignedDriver',
      populate: { path: 'user', select: 'name phone avatarUrl' },
    });

  if (!ambulance) {
    throw new ApiError(404, 'Ambulance not found.');
  }

  if (req.user.role !== ROLES.ADMIN) {
    const owner = await getOwnerProfileForUser(req.user._id);
    if (ambulance.owner._id.toString() !== owner._id.toString()) {
      throw new ApiError(403, 'You do not own this ambulance.');
    }
  }

  return ApiResponse.success(res, {
    message: 'Ambulance details fetched.',
    data: ambulance,
  });
});

const uploadAmbulanceDocuments = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const ambulance = await Ambulance.findOne({ _id: req.params.id, owner: owner._id });
  if (!ambulance) {
    throw new ApiError(404, 'Ambulance not found for this owner.');
  }

  const files = req.files || {};
  const fields = ['rc', 'insurance', 'permit', 'fitness'];
  let updated = false;

  for (const field of fields) {
    if (files[field] && files[field][0]) {
      const uploaded = await uploadFile(
        files[field][0],
        `doctor_adda/ambulances/${ambulance._id}`
      );
      ambulance.documents[field] = {
        url: uploaded.url,
        publicId: uploaded.publicId,
        number: req.body[`${field}Number`] || ambulance.documents[field]?.number || '',
        expiryDate: req.body[`${field}Expiry`]
          ? new Date(req.body[`${field}Expiry`])
          : ambulance.documents[field]?.expiryDate,
        status: 'pending',
      };
      updated = true;
    } else if (req.body[`${field}Url`]) {
      ambulance.documents[field] = {
        url: req.body[`${field}Url`],
        publicId: '',
        number: req.body[`${field}Number`] || '',
        expiryDate: req.body[`${field}Expiry`]
          ? new Date(req.body[`${field}Expiry`])
          : undefined,
        status: 'pending',
      };
      updated = true;
    }
  }

  if (!updated) {
    throw new ApiError(400, 'No ambulance documents provided.');
  }

  if (ambulance.verificationStatus === 'rejected') {
    ambulance.verificationStatus = 'pending';
  }
  await ambulance.save();

  return ApiResponse.success(res, {
    message: 'Ambulance documents uploaded successfully.',
    data: ambulance.documents,
  });
});

const updateAvailability = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const ambulance = await Ambulance.findOne({ _id: req.params.id, owner: owner._id });
  if (!ambulance) {
    throw new ApiError(404, 'Ambulance not found for this owner.');
  }

  if (
    req.body.availabilityStatus === 'available' &&
    ambulance.verificationStatus !== 'approved'
  ) {
    throw new ApiError(403, 'Ambulance must be approved by admin before going available.');
  }

  ambulance.availabilityStatus = req.body.availabilityStatus;
  ambulance.isOnline =
    req.body.isOnline !== undefined
      ? req.body.isOnline
      : req.body.availabilityStatus === 'available';

  await ambulance.save();

  return ApiResponse.success(res, {
    message: 'Ambulance availability updated.',
    data: ambulance,
  });
});

const searchNearbyAmbulances = asyncHandler(async (req, res) => {
  const { lat, lng, destLat, destLng, ambulanceType, radiusKm } = req.query;
  const maxDistanceMeters = Number(radiusKm || 15) * 1000;

  const matchQuery = {
    isActive: true,
    verificationStatus: 'approved',
    availabilityStatus: 'available',
    isOnline: true,
  };
  if (ambulanceType) {
    matchQuery.ambulanceType = ambulanceType;
  }

  const nearby = await Ambulance.aggregate([
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [Number(lng), Number(lat)],
        },
        distanceField: 'distanceMeters',
        maxDistance: maxDistanceMeters,
        spherical: true,
        query: matchQuery,
      },
    },
    { $limit: 25 },
  ]);

  let tripMetrics = null;
  if (destLat !== undefined && destLng !== undefined) {
    tripMetrics = await calculateRouteMetrics(
      [Number(lng), Number(lat)],
      [Number(destLng), Number(destLat)]
    );
  }

  const enriched = await Promise.all(
    nearby.map(async (amb) => {
      const distanceFromPickupKm = Number((amb.distanceMeters / 1000).toFixed(2));
      const etaToPickupMin = Math.max(2, Math.ceil((distanceFromPickupKm / 35) * 60));

      let estimatedFare = null;
      if (tripMetrics) {
        estimatedFare = await calculateFareBreakdown({
          ambulanceType: amb.ambulanceType,
          distanceKm: tripMetrics.distanceKm,
          durationMin: tripMetrics.durationMin,
          ambulance: amb,
        });
      }

      return {
        ...amb,
        distanceFromPickupKm,
        etaToPickupMin,
        tripMetrics,
        estimatedFare,
      };
    })
  );

  return ApiResponse.success(res, {
    message: 'Nearby available ambulances fetched.',
    data: enriched,
  });
});

module.exports = {
  registerAmbulance,
  getMyAmbulances,
  getAmbulanceById,
  uploadAmbulanceDocuments,
  updateAvailability,
  searchNearbyAmbulances,
};
