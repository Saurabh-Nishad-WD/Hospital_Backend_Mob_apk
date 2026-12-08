const express = require('express');
const authController = require('../controllers/auth.controller');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimiter');
const {
  registerSchema,
  loginPasswordSchema,
  loginOtpSchema,
  refreshTokenSchema,
  changePasswordSchema,
} = require('../validators/auth.validator');

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginPasswordSchema), authController.loginWithPassword);
router.post('/login-otp', authLimiter, validate(loginOtpSchema), authController.loginWithOtp);
router.post('/refresh-token', validate(refreshTokenSchema), authController.refreshToken);

router.get('/me', authenticate, authController.getMe);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword
);
router.post('/logout', authenticate, authController.logout);

module.exports = router;
