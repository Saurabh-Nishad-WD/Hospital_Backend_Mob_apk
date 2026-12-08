const mongoose = require('mongoose');
const {
  AMBULANCE_TYPES,
  BOOKING_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} = require('../constants/enums');

const locationPointSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true },
    landmark: { type: String, trim: true, default: '' },
    contactName: { type: String, trim: true, default: '' },
    contactPhone: { type: String, trim: true, default: '' },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
    },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUSES),
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    note: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OwnerProfile',
      default: null,
      index: true,
    },
    ambulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
      index: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverProfile',
      default: null,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    ambulanceType: {
      type: String,
      enum: AMBULANCE_TYPES,
      required: true,
      index: true,
    },
    pickup: {
      type: locationPointSchema,
      required: true,
    },
    destination: {
      type: locationPointSchema,
      required: true,
    },
    patientDetails: {
      name: { type: String, default: '' },
      age: { type: Number },
      gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
      condition: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUSES),
      default: BOOKING_STATUSES.PENDING,
      index: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    rejectedByDrivers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DriverProfile' }],
      default: [],
    },
    assignmentMode: {
      type: String,
      enum: ['auto', 'manual'],
      default: 'auto',
    },
    estimatedDistanceKm: {
      type: Number,
      required: true,
      min: 0,
    },
    estimatedDurationMin: {
      type: Number,
      required: true,
      min: 0,
    },
    actualDistanceKm: {
      type: Number,
      min: 0,
    },
    actualDurationMin: {
      type: Number,
      min: 0,
    },
    fareBreakdown: {
      baseFare: { type: Number, default: 0 },
      distanceFare: { type: Number, default: 0 },
      timeFare: { type: Number, default: 0 },
      surgeMultiplier: { type: Number, default: 1 },
      taxAmount: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
      totalFare: { type: Number, default: 0 },
      platformCommissionRate: { type: Number, default: 15 },
      platformCommissionAmount: { type: Number, default: 0 },
      ownerEarningAmount: { type: Number, default: 0 },
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'online',
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    pickupOtpVerifiedAt: {
      type: Date,
    },
    tripStartedAt: {
      type: Date,
    },
    tripCompletedAt: {
      type: Date,
    },
    cancelledBy: {
      type: String,
      enum: ['customer', 'driver', 'owner', 'admin', null],
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
    },
    rating: {
      score: { type: Number, min: 1, max: 5 },
      review: { type: String, default: '' },
      ratedAt: { type: Date },
    },
  },
  { timestamps: true }
);

bookingSchema.index({ 'pickup.location': '2dsphere' });
bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ owner: 1, status: 1, createdAt: -1 });
bookingSchema.index({ driver: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
