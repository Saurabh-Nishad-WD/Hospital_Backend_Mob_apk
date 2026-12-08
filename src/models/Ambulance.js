const mongoose = require('mongoose');
const {
  AMBULANCE_TYPES,
  AMBULANCE_AVAILABILITY,
  VERIFICATION_STATUSES,
  DEFAULT_FARES,
} = require('../constants/enums');

const vehicleDocSchema = new mongoose.Schema(
  {
    url: { type: String, default: '' },
    publicId: { type: String, default: '' },
    number: { type: String, default: '' },
    expiryDate: { type: Date },
    status: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'pending',
    },
  },
  { _id: false }
);

const ambulanceSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OwnerProfile',
      required: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    assignedDriver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverProfile',
      default: null,
      index: true,
    },
    registrationNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    vehicleMake: {
      type: String,
      trim: true,
      default: '',
    },
    vehicleModel: {
      type: String,
      trim: true,
      default: '',
    },
    vehicleYear: {
      type: Number,
      min: 1990,
      max: 2100,
    },
    ambulanceType: {
      type: String,
      enum: AMBULANCE_TYPES,
      required: true,
      index: true,
    },
    equipmentList: {
      type: [String],
      default: [],
    },
    baseFare: {
      type: Number,
      min: 0,
    },
    perKmRate: {
      type: Number,
      min: 0,
    },
    perMinRate: {
      type: Number,
      min: 0,
    },
    documents: {
      rc: { type: vehicleDocSchema, default: () => ({}) },
      insurance: { type: vehicleDocSchema, default: () => ({}) },
      permit: { type: vehicleDocSchema, default: () => ({}) },
      fitness: { type: vehicleDocSchema, default: () => ({}) },
    },
    photos: {
      type: [String],
      default: [],
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'pending',
      index: true,
    },
    verificationRemarks: {
      type: String,
      default: '',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    verifiedAt: {
      type: Date,
    },
    availabilityStatus: {
      type: String,
      enum: AMBULANCE_AVAILABILITY,
      default: 'offline',
      index: true,
    },
    isOnline: {
      type: Boolean,
      default: false,
      index: true,
    },
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [77.209, 28.6139],
      },
    },
    heading: {
      type: Number,
      default: 0,
    },
    lastLocationAt: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

ambulanceSchema.index({ currentLocation: '2dsphere' });
ambulanceSchema.index({ ambulanceType: 1, availabilityStatus: 1, verificationStatus: 1, isActive: 1 });

ambulanceSchema.pre('save', function (next) {
  const defaults = DEFAULT_FARES[this.ambulanceType] || DEFAULT_FARES.BLS;
  if (this.baseFare === undefined || this.baseFare === null) {
    this.baseFare = defaults.baseFare;
  }
  if (this.perKmRate === undefined || this.perKmRate === null) {
    this.perKmRate = defaults.perKmRate;
  }
  if (this.perMinRate === undefined || this.perMinRate === null) {
    this.perMinRate = defaults.perMinRate;
  }
  next();
});

module.exports = mongoose.model('Ambulance', ambulanceSchema);
