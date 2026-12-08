const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const createLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    message: {
      success: false,
      message,
    },
  });

const globalLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: 'Too many requests from this IP. Please try again later.',
});

const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Too many authentication attempts. Please try again later.',
});

const otpLimiter = createLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Too many OTP requests. Please wait before trying again.',
});

module.exports = { globalLimiter, authLimiter, otpLimiter };
