const { v4: uuidv4 } = require('uuid');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const { ROLES } = require('../constants/enums');
const {
  assertBookingParticipant,
  getOwnerProfileForUser,
  getDriverProfileForUser,
} = require('../utils/access');
const {
  createGatewayOrder,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} = require('../services/payment.service');
const { emitToRoom, notifyUser } = require('../services/notification.service');
const { Payment, Booking, OwnerProfile } = require('../models');

const creditOwnerAndFinalizeBooking = async (payment, booking) => {
  if (payment.status === 'paid') {
    return;
  }

  payment.status = 'paid';
  payment.paidAt = new Date();
  await payment.save();

  booking.paymentStatus = 'paid';
  await booking.save();

  if (booking.owner && payment.ownerEarningAmount > 0) {
    await OwnerProfile.findByIdAndUpdate(booking.owner, {
      $inc: {
        totalEarnings: payment.ownerEarningAmount,
        walletBalance: payment.ownerEarningAmount,
      },
    });
  }

  emitToRoom(`booking:${booking._id.toString()}`, 'payment:updated', {
    bookingId: booking._id,
    paymentId: payment._id,
    status: 'paid',
  });
};

const initiatePayment = asyncHandler(async (req, res) => {
  const { bookingId, method } = req.body;
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);

  if (booking.paymentStatus === 'paid') {
    throw new ApiError(400, 'Booking is already paid.');
  }

  const amount = booking.fareBreakdown?.totalFare || 0;
  const commission = booking.fareBreakdown?.platformCommissionAmount || 0;
  const ownerEarning = booking.fareBreakdown?.ownerEarningAmount || 0;

  booking.paymentMethod = method;
  await booking.save();

  const transactionId = `TXN-${uuidv4().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

  if (method === 'cash') {
    const payment = await Payment.create({
      booking: booking._id,
      customer: booking.customer,
      owner: booking.owner,
      amount,
      method: 'cash',
      gateway: 'cash',
      transactionId,
      status: 'pending',
      platformCommissionAmount: commission,
      ownerEarningAmount: ownerEarning,
      settlementStatus: 'not_applicable',
    });

    return ApiResponse.created(res, {
      message: 'Cash payment recorded. Driver/owner must confirm cash collection.',
      data: { payment },
    });
  }

  const gatewayOrder = await createGatewayOrder({
    amountInInr: amount,
    receipt: booking.bookingCode,
    notes: {
      bookingId: booking._id.toString(),
      bookingCode: booking.bookingCode,
    },
  });

  const payment = await Payment.create({
    booking: booking._id,
    customer: booking.customer,
    owner: booking.owner,
    amount,
    method: 'online',
    gateway: 'razorpay',
    razorpayOrderId: gatewayOrder.orderId,
    transactionId,
    status: 'created',
    platformCommissionAmount: commission,
    ownerEarningAmount: ownerEarning,
    settlementStatus: 'pending',
  });

  return ApiResponse.created(res, {
    message: 'Razorpay payment order created.',
    data: {
      payment,
      gatewayOrder,
    },
  });
});

const verifyOnlinePayment = asyncHandler(async (req, res) => {
  const { bookingId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  const isValid = verifyRazorpaySignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!isValid) {
    throw new ApiError(400, 'Invalid Razorpay payment signature.');
  }

  const payment = await Payment.findOne({ booking: bookingId, razorpayOrderId });
  if (!payment) {
    throw new ApiError(404, 'Payment order not found.');
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  payment.razorpayPaymentId = razorpayPaymentId;
  payment.razorpaySignature = razorpaySignature;

  await creditOwnerAndFinalizeBooking(payment, booking);

  await notifyUser({
    userId: booking.customer,
    title: 'Payment Successful',
    body: `Payment of INR ${payment.amount} for ${booking.bookingCode} confirmed.`,
    type: 'payment_update',
    data: { bookingId: booking._id, transactionId: payment.transactionId },
  });

  return ApiResponse.success(res, {
    message: 'Payment verified and completed.',
    data: payment,
  });
});

const confirmCashPayment = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);
  if (![ROLES.DRIVER, ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER, ROLES.ADMIN].includes(req.user.role)) {
    throw new ApiError(403, 'Only driver, owner, or admin can confirm cash collection.');
  }

  let payment = await Payment.findOne({ booking: booking._id, method: 'cash' });
  if (!payment) {
    payment = await Payment.create({
      booking: booking._id,
      customer: booking.customer,
      owner: booking.owner,
      amount: booking.fareBreakdown?.totalFare || 0,
      method: 'cash',
      gateway: 'cash',
      transactionId: `CASH-${uuidv4().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
      status: 'pending',
      platformCommissionAmount: booking.fareBreakdown?.platformCommissionAmount || 0,
      ownerEarningAmount: booking.fareBreakdown?.ownerEarningAmount || 0,
      settlementStatus: 'not_applicable',
    });
  }

  await creditOwnerAndFinalizeBooking(payment, booking);

  return ApiResponse.success(res, {
    message: 'Cash payment confirmed.',
    data: payment,
  });
});

const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.rawBody || JSON.stringify(req.body);

  if (!signature || !verifyWebhookSignature(rawBody, signature)) {
    throw new ApiError(400, 'Invalid Razorpay webhook signature.');
  }

  const event = req.body?.event;
  const entity = req.body?.payload?.payment?.entity;

  if (event === 'payment.captured' && entity) {
    const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
    if (payment && payment.status !== 'paid') {
      payment.razorpayPaymentId = entity.id;
      const booking = await Booking.findById(payment.booking);
      if (booking) {
        await creditOwnerAndFinalizeBooking(payment, booking);
      }
    }
  } else if (event === 'payment.failed' && entity) {
    const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
    if (payment) {
      payment.status = 'failed';
      await payment.save();
      await Booking.findByIdAndUpdate(payment.booking, { paymentStatus: 'failed' });
    }
  }

  return ApiResponse.success(res, { message: 'Webhook processed.' });
});

const refundPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.paymentId);
  if (!payment) throw new ApiError(404, 'Payment record not found.');

  if (payment.status !== 'paid') {
    throw new ApiError(400, 'Only paid transactions can be refunded.');
  }

  const refundAmount = req.body.amount || payment.amount;
  if (refundAmount > payment.amount) {
    throw new ApiError(400, 'Refund amount cannot exceed original payment amount.');
  }

  const isPartial = refundAmount < payment.amount;
  payment.status = isPartial ? 'partially_refunded' : 'refunded';
  payment.refundDetails = {
    refundId: `rfnd_${uuidv4().replace(/-/g, '').slice(0, 14)}`,
    amount: refundAmount,
    reason: req.body.reason,
    refundedAt: new Date(),
    refundedBy: req.user._id,
    status: 'processed',
  };
  await payment.save();

  await Booking.findByIdAndUpdate(payment.booking, {
    paymentStatus: isPartial ? 'partially_refunded' : 'refunded',
  });

  return ApiResponse.success(res, {
    message: 'Refund processed successfully.',
    data: payment,
  });
});

const getPaymentHistory = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};

  if (req.user.role === ROLES.CUSTOMER) {
    filter.customer = req.user._id;
  } else if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(req.user.role)) {
    const owner = await getOwnerProfileForUser(req.user._id);
    filter.owner = owner._id;
  } else if (req.user.role === ROLES.DRIVER) {
    const driver = await getDriverProfileForUser(req.user._id);
    const bookingIds = await Booking.find({ driver: driver._id }).distinct('_id');
    filter.booking = { $in: bookingIds };
  }

  if (req.query.status) {
    filter.status = req.query.status;
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('booking', 'bookingCode status ambulanceType pickup.address destination.address'),
    Payment.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Payment history fetched.',
    data: payments,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

module.exports = {
  initiatePayment,
  verifyOnlinePayment,
  confirmCashPayment,
  handleRazorpayWebhook,
  refundPayment,
  getPaymentHistory,
};
