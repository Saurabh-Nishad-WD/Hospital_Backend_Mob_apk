const express = require('express');
const paymentController = require('../controllers/payment.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES } = require('../constants/enums');
const {
  createPaymentOrderSchema,
  verifyRazorpayPaymentSchema,
  refundPaymentSchema,
} = require('../validators/common.validator');

const router = express.Router();

// Razorpay server-to-server webhook (rawBody verified with HMAC)
router.post('/webhook/razorpay', paymentController.handleRazorpayWebhook);

router.use(authenticate);

router.post(
  '/initiate',
  authorize(ROLES.CUSTOMER, ROLES.ADMIN),
  validate(createPaymentOrderSchema),
  paymentController.initiatePayment
);

router.post(
  '/verify-razorpay',
  authorize(ROLES.CUSTOMER, ROLES.ADMIN),
  validate(verifyRazorpayPaymentSchema),
  paymentController.verifyOnlinePayment
);

router.post(
  '/confirm-cash/:bookingId',
  authorize(ROLES.DRIVER, ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER, ROLES.ADMIN),
  paymentController.confirmCashPayment
);

router.post(
  '/:paymentId/refund',
  authorize(ROLES.ADMIN),
  validate(refundPaymentSchema),
  paymentController.refundPayment
);

router.get('/history', paymentController.getPaymentHistory);

module.exports = router;
