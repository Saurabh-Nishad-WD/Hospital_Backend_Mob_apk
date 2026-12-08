const mongoose = require('mongoose');
const { OWNER_TYPES, VERIFICATION_STATUSES } = require('../constants/enums');

const documentItemSchema = new mongoose.Schema(
  {
    url: { type: String, default: '' },
    publicId: { type: String, default: '' },
    documentNumber: { type: String, default: '' },
    uploadedAt: { type: Date },
  },
  { _id: false }
);

const ownerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    ownerType: {
      type: String,
      enum: Object.values(OWNER_TYPES),
      required: true,
      index: true,
    },
    businessName: {
      type: String,
      trim: true,
      default: '',
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: '',
    },
    gstNumber: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      line1: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
    },
    bankDetails: {
      accountHolderName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      bankName: { type: String, default: '' },
      upiId: { type: String, default: '' },
    },
    documents: {
      identityProof: { type: documentItemSchema, default: () => ({}) },
      panCard: { type: documentItemSchema, default: () => ({}) },
      businessLicense: { type: documentItemSchema, default: () => ({}) },
      gstCertificate: { type: documentItemSchema, default: () => ({}) },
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
    commissionRateOverride: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    totalEarnings: {
      type: Number,
      default: 0,
    },
    walletBalance: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('OwnerProfile', ownerProfileSchema);
