const express = require('express');
const otpController = require('../controllers/otp.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { otpLimiter } = require('../middlewares/rateLimiter');
const { ROLES } = require('../constants/enums');
const {
  sendAuthOtpSchema,
  verifyAuthOtpSchema,
  verifyPickupOtpSchema,
} = require('../validators/common.validator');

const router = express.Router();

router.post('/send', otpLimiter, validate(sendAuthOtpSchema), otpController.sendAuthOtp);
router.post('/verify', otpLimiter, validate(verifyAuthOtpSchema), otpController.verifyAuthOtp);

router.post(
  '/booking/:bookingId/send-pickup',
  authenticate,
  otpLimiter,
  otpController.sendPickupOtp
);

router.post(
  '/booking/verify-pickup',
  authenticate,
  authorize(ROLES.DRIVER, ROLES.ADMIN),
  validate(verifyPickupOtpSchema),
  otpController.verifyPickupOtp
);

module.exports = router;
