const express = require('express');

const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/customers', require('./customer.routes'));
router.use('/owners', require('./owner.routes'));
router.use('/drivers', require('./driver.routes'));
router.use('/ambulances', require('./ambulance.routes'));
router.use('/fleet', require('./fleet.routes'));
router.use('/hospitals', require('./hospital.routes'));
router.use('/bookings', require('./booking.routes'));
router.use('/locations', require('./location.routes'));
router.use('/otp', require('./otp.routes'));
router.use('/payments', require('./payment.routes'));
router.use('/dashboards', require('./dashboard.routes'));
router.use('/admin', require('./admin.routes'));
router.use('/notifications', require('./notification.routes'));

module.exports = router;
