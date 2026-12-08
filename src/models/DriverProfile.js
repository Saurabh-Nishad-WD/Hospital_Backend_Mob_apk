const mongoose = require('mongoose');
const { DRIVER_DUTY_STATUSES, VERIFICATION_STATUSES } = require('../constants/enums');

const driverProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OwnerProfile',
      default: null,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    assignedAmbulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
      index: true,
    },
    licenseNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    licenseExpiry: {
      type: Date,
    },
    licenseDocumentUrl: {
      type: String,
      default: '',
    },
    aadhaarNumber: {
      type: String,
      trim: true,
      default: '',
    },
    policeVerificationUrl: {
      type: String,
      default: '',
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
    isOnline: {
      type: Boolean,
      default: false,
      index: true,
    },
    dutyStatus: {
      type: String,
      enum: DRIVER_DUTY_STATUSES,
      default: 'offline',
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
    ratingAvg: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
    totalTrips: {
      type: Number,
      default: 0,
    },
    totalEarnings: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

driverProfileSchema.index({ currentLocation: '2dsphere' });
driverProfileSchema.index({ owner: 1, dutyStatus: 1, verificationStatus: 1 });

module.exports = mongoose.model('DriverProfile', driverProfileSchema);
