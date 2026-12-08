const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');
const { OtpRecord } = require('../models');

const generateNumericOtp = (length = 6) => {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(crypto.randomInt(min, max + 1));
};

const createOtp = async ({ identifier, purpose, bookingId = null, length = 6 }) => {
  // Invalidate any previous unused OTPs for the same identifier + purpose (+ booking)
  const filter = { identifier, purpose, isUsed: false };
  if (bookingId) filter.booking = bookingId;
  await OtpRecord.updateMany(filter, { $set: { isUsed: true } });

  const code = generateNumericOtp(length);
  const otpHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + env.otp.expiryMinutes * 60 * 1000);

  const record = await OtpRecord.create({
    identifier,
    booking: bookingId,
    purpose,
    otpHash,
    maxAttempts: env.otp.maxRetries,
    expiresAt,
  });

  logger.info(`OTP generated for ${identifier} [${purpose}]`, {
    expiresAt: expiresAt.toISOString(),
  });

  return {
    recordId: record._id,
    expiresAt,
    // Only returned when OTP_EXPOSE_IN_RESPONSE=true (dev/test)
    otp: env.otp.exposeInResponse ? code : undefined,
  };
};

const verifyOtp = async ({ identifier, purpose, otp, bookingId = null }) => {
  const query = {
    identifier,
    purpose,
    isUsed: false,
  };
  if (bookingId) {
    query.booking = bookingId;
  }

  const record = await OtpRecord.findOne(query).sort({ createdAt: -1 });
  if (!record) {
    throw new ApiError(400, 'OTP not found or already used. Please request a new OTP.');
  }

  if (record.expiresAt < new Date()) {
    record.isUsed = true;
    await record.save();
    throw new ApiError(400, 'OTP has expired. Please request a new OTP.');
  }

  if (record.attempts >= record.maxAttempts) {
    record.isUsed = true;
    await record.save();
    throw new ApiError(429, 'Maximum OTP verification attempts exceeded. Request a new OTP.');
  }

  const isMatch = await record.verifyOtp(otp);
  if (!isMatch) {
    record.attempts += 1;
    if (record.attempts >= record.maxAttempts) {
      record.isUsed = true;
    }
    await record.save();
    const remaining = Math.max(0, record.maxAttempts - record.attempts);
    throw new ApiError(400, `Invalid OTP. ${remaining} attempt(s) remaining.`);
  }

  record.isUsed = true;
  record.verifiedAt = new Date();
  await record.save();

  return record;
};

module.exports = { createOtp, verifyOtp };
