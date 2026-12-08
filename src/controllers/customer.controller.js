const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const { CustomerProfile, Booking, User } = require('../models');

const getProfile = asyncHandler(async (req, res) => {
  let profile = await CustomerProfile.findOne({ user: req.user._id }).populate('user');
  if (!profile) {
    profile = await CustomerProfile.create({ user: req.user._id });
  }
  return ApiResponse.success(res, {
    message: 'Customer profile fetched.',
    data: profile,
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, email, bloodGroup, medicalNotes, defaultPaymentMethod } = req.body;

  if (name || email) {
    await User.findByIdAndUpdate(req.user._id, {
      ...(name ? { name } : {}),
      ...(email ? { email: email.toLowerCase() } : {}),
    });
  }

  const profile = await CustomerProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      $set: {
        ...(bloodGroup !== undefined ? { bloodGroup } : {}),
        ...(medicalNotes !== undefined ? { medicalNotes } : {}),
        ...(defaultPaymentMethod !== undefined ? { defaultPaymentMethod } : {}),
      },
    },
    { new: true, upsert: true }
  ).populate('user');

  return ApiResponse.success(res, {
    message: 'Customer profile updated.',
    data: profile,
  });
});

const addEmergencyContact = asyncHandler(async (req, res) => {
  const { name, phone, relation } = req.body;
  if (!name || !phone) {
    throw new ApiError(422, 'Emergency contact name and phone are required.');
  }

  const profile = await CustomerProfile.findOneAndUpdate(
    { user: req.user._id },
    { $push: { emergencyContacts: { name, phone, relation: relation || '' } } },
    { new: true, upsert: true }
  );

  return ApiResponse.created(res, {
    message: 'Emergency contact added.',
    data: profile.emergencyContacts,
  });
});

const removeEmergencyContact = asyncHandler(async (req, res) => {
  const profile = await CustomerProfile.findOneAndUpdate(
    { user: req.user._id },
    { $pull: { emergencyContacts: { _id: req.params.contactId } } },
    { new: true }
  );

  return ApiResponse.success(res, {
    message: 'Emergency contact removed.',
    data: profile ? profile.emergencyContacts : [],
  });
});

const addSavedAddress = asyncHandler(async (req, res) => {
  const { label, address, lat, lng } = req.body;
  if (!label || !address || lat === undefined || lng === undefined) {
    throw new ApiError(422, 'label, address, lat, and lng are required.');
  }

  const profile = await CustomerProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      $push: {
        savedAddresses: {
          label,
          address,
          location: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
        },
      },
    },
    { new: true, upsert: true }
  );

  return ApiResponse.created(res, {
    message: 'Saved address added.',
    data: profile.savedAddresses,
  });
});

const getBookingHistory = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { customer: req.user._id };
  if (req.query.status) {
    filter.status = req.query.status;
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('ambulance', 'registrationNumber ambulanceType vehicleModel')
      .populate({
        path: 'driver',
        populate: { path: 'user', select: 'name phone avatarUrl' },
      }),
    Booking.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Customer booking history fetched.',
    data: bookings,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

module.exports = {
  getProfile,
  updateProfile,
  addEmergencyContact,
  removeEmergencyContact,
  addSavedAddress,
  getBookingHistory,
};
