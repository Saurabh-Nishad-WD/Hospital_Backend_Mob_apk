const Joi = require('joi');
const { AMBULANCE_TYPES, PAYMENT_METHODS, BOOKING_STATUSES } = require('../constants/enums');

const coordinatesSchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
});

const estimateFareSchema = Joi.object({
  pickup: coordinatesSchema.required(),
  destination: coordinatesSchema.required(),
  ambulanceType: Joi.string()
    .valid(...AMBULANCE_TYPES)
    .required(),
});

const createBookingSchema = Joi.object({
  ambulanceType: Joi.string()
    .valid(...AMBULANCE_TYPES)
    .required(),
  ambulanceId: Joi.string().hex().length(24).optional(),
  assignmentMode: Joi.string().valid('auto', 'manual').default('auto'),
  paymentMethod: Joi.string()
    .valid(...PAYMENT_METHODS)
    .default('online'),
  pickup: Joi.object({
    address: Joi.string().trim().required(),
    landmark: Joi.string().trim().allow('').optional(),
    contactName: Joi.string().trim().allow('').optional(),
    contactPhone: Joi.string().trim().allow('').optional(),
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required(),
  }).required(),
  destination: Joi.object({
    address: Joi.string().trim().required(),
    landmark: Joi.string().trim().allow('').optional(),
    contactName: Joi.string().trim().allow('').optional(),
    contactPhone: Joi.string().trim().allow('').optional(),
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required(),
  }).required(),
  patientDetails: Joi.object({
    name: Joi.string().trim().allow('').optional(),
    age: Joi.number().min(0).max(150).optional(),
    gender: Joi.string().valid('male', 'female', 'other', '').optional(),
    condition: Joi.string().trim().allow('').optional(),
    notes: Joi.string().trim().allow('').optional(),
  }).optional(),
});

const assignDriverSchema = Joi.object({
  driverId: Joi.string().hex().length(24).required(),
  ambulanceId: Joi.string().hex().length(24).optional(),
});

const updateStatusSchema = Joi.object({
  status: Joi.string()
    .valid(
      BOOKING_STATUSES.ARRIVING,
      BOOKING_STATUSES.ARRIVED,
      BOOKING_STATUSES.TRIP_STARTED,
      BOOKING_STATUSES.COMPLETED
    )
    .required(),
  actualDistanceKm: Joi.number().min(0).optional(),
  actualDurationMin: Joi.number().min(0).optional(),
  note: Joi.string().trim().max(300).optional(),
});

const cancelBookingSchema = Joi.object({
  reason: Joi.string().trim().min(2).max(500).required(),
});

const rateBookingSchema = Joi.object({
  score: Joi.number().min(1).max(5).required(),
  review: Joi.string().trim().max(1000).allow('').optional(),
});

module.exports = {
  estimateFareSchema,
  createBookingSchema,
  assignDriverSchema,
  updateStatusSchema,
  cancelBookingSchema,
  rateBookingSchema,
};
