const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OTP_PURPOSES } = require('../constants/enums');

const otpRecordSchema = new mongoose.Schema(
  {
    identifier: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      index: true,
    },
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      required: true,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    isUsed: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

otpRecordSchema.index({ identifier: 1, purpose: 1, isUsed: 1 });

otpRecordSchema.methods.verifyOtp = async function (plainOtp) {
  return bcrypt.compare(String(plainOtp), this.otpHash);
};

module.exports = mongoose.model('OtpRecord', otpRecordSchema);
