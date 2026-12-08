const express = require('express');
const bookingController = require('../controllers/booking.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES } = require('../constants/enums');
const {
  estimateFareSchema,
  createBookingSchema,
  assignDriverSchema,
  updateStatusSchema,
  cancelBookingSchema,
  rateBookingSchema,
} = require('../validators/booking.validator');

const router = express.Router();

router.use(authenticate);

router.post('/estimate', validate(estimateFareSchema), bookingController.estimateFare);

router.post(
  '/',
  authorize(ROLES.CUSTOMER),
  validate(createBookingSchema),
  bookingController.createBooking
);

router.get('/', bookingController.getMyBookings);
router.get('/:id', bookingController.getBookingById);

router.post(
  '/:id/accept',
  authorize(ROLES.DRIVER, ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  bookingController.acceptBooking
);

router.post(
  '/:id/reject',
  authorize(ROLES.DRIVER, ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  bookingController.rejectBooking
);

router.post(
  '/:id/assign-driver',
  authorize(ROLES.FLEET_OWNER, ROLES.SINGLE_OWNER, ROLES.ADMIN),
  validate(assignDriverSchema),
  bookingController.assignDriver
);

router.patch(
  '/:id/status',
  authorize(ROLES.DRIVER, ROLES.ADMIN),
  validate(updateStatusSchema),
  bookingController.updateBookingStatus
);

router.post('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);

router.post(
  '/:id/rate',
  authorize(ROLES.CUSTOMER),
  validate(rateBookingSchema),
  bookingController.rateBooking
);

module.exports = router;
