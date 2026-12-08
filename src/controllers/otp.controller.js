const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { BOOKING_STATUSES, ROLES } = require('../constants/enums');
const { assertBookingParticipant } = require('../utils/access');
const otpService = require('../services/otp.service');
const { emitToRoom } = require('../services/notification.service');
const { Booking } = require('../models');

const sendAuthOtp = asyncHandler(async (req, res) => {
  const { phone, purpose } = req.body;
  const result = await otpService.createOtp({
    identifier: phone,
    purpose,
  });

  return ApiResponse.success(res, {
    message: 'OTP generated and sent.',
    data: result,
  });
});

const verifyAuthOtp = asyncHandler(async (req, res) => {
  const { phone, otp, purpose } = req.body;
  const record = await otpService.verifyOtp({
    identifier: phone,
    purpose,
    otp,
  });

  return ApiResponse.success(res, {
    message: 'OTP verified successfully.',
    data: { verified: true, verifiedAt: record.verifiedAt },
  });
});

const sendPickupOtp = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);

  if (![BOOKING_STATUSES.DRIVER_ASSIGNED, BOOKING_STATUSES.ARRIVING, BOOKING_STATUSES.ARRIVED].includes(booking.status)) {
    throw new ApiError(
      400,
      `Pickup OTP can only be issued before trip start (current: "${booking.status}").`
    );
  }

  const result = await otpService.createOtp({
    identifier: booking._id.toString(),
    purpose: 'trip_pickup',
    bookingId: booking._id,
  });

  return ApiResponse.success(res, {
    message: 'Pickup OTP generated.',
    data: result,
  });
});

const verifyPickupOtp = asyncHandler(async (req, res) => {
  const { bookingId, otp } = req.body;
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);

  if (![ROLES.DRIVER, ROLES.ADMIN].includes(req.user.role)) {
    throw new ApiError(403, 'Only the assigned driver or admin can verify pickup OTP.');
  }

  if (booking.status !== BOOKING_STATUSES.ARRIVED) {
    throw new ApiError(
      400,
      `Pickup OTP can only be verified when booking status is "Arrived" (current: "${booking.status}").`
    );
  }

  await otpService.verifyOtp({
    identifier: booking._id.toString(),
    purpose: 'trip_pickup',
    otp,
    bookingId: booking._id,
  });

  booking.status = BOOKING_STATUSES.OTP_VERIFIED;
  booking.pickupOtpVerifiedAt = new Date();
  booking.statusHistory.push({
    status: BOOKING_STATUSES.OTP_VERIFIED,
    updatedBy: req.user._id,
    note: 'Pickup OTP verified',
  });
  await booking.save();

  emitToRoom(`booking:${booking._id.toString()}`, 'booking:status:updated', {
    bookingId: booking._id,
    status: booking.status,
  });

  return ApiResponse.success(res, {
    message: 'Pickup OTP verified. Trip can now be started.',
    data: booking,
  });
});

module.exports = {
  sendAuthOtp,
  verifyAuthOtp,
  sendPickupOtp,
  verifyPickupOtp,
};
