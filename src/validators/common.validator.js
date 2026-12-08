const Joi = require('joi');
const { OTP_PURPOSES, VERIFICATION_STATUSES } = require('../constants/enums');

const sendAuthOtpSchema = Joi.object({
  phone: Joi.string().trim().min(8).max(20).required(),
  purpose: Joi.string()
    .valid('auth_login', 'auth_register', 'password_reset')
    .default('auth_login'),
});

const verifyAuthOtpSchema = Joi.object({
  phone: Joi.string().trim().min(8).max(20).required(),
  otp: Joi.string().trim().length(6).required(),
  purpose: Joi.string()
    .valid(...OTP_PURPOSES)
    .default('auth_login'),
});

const verifyPickupOtpSchema = Joi.object({
  bookingId: Joi.string().hex().length(24).required(),
  otp: Joi.string().trim().length(6).required(),
});

const updateLocationSchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
  heading: Joi.number().min(0).max(360).default(0),
  bookingId: Joi.string().hex().length(24).optional(),
});

const verifyEntitySchema = Joi.object({
  status: Joi.string()
    .valid(...VERIFICATION_STATUSES)
    .required(),
  remarks: Joi.string().trim().max(500).allow('').optional(),
});

const suspendUserSchema = Joi.object({
  isSuspended: Joi.boolean().required(),
  reason: Joi.string().trim().max(500).allow('').optional(),
});

const createPaymentOrderSchema = Joi.object({
  bookingId: Joi.string().hex().length(24).required(),
  method: Joi.string().valid('online', 'cash').required(),
});

const verifyRazorpayPaymentSchema = Joi.object({
  bookingId: Joi.string().hex().length(24).required(),
  razorpayOrderId: Joi.string().required(),
  razorpayPaymentId: Joi.string().required(),
  razorpaySignature: Joi.string().required(),
});

const refundPaymentSchema = Joi.object({
  amount: Joi.number().min(1).optional(),
  reason: Joi.string().trim().min(2).max(500).required(),
});

module.exports = {
  sendAuthOtpSchema,
  verifyAuthOtpSchema,
  verifyPickupOtpSchema,
  updateLocationSchema,
  verifyEntitySchema,
  suspendUserSchema,
  createPaymentOrderSchema,
  verifyRazorpayPaymentSchema,
  refundPaymentSchema,
};
