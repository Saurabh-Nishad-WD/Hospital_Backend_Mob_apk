const express = require('express');
const customerController = require('../controllers/customer.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/profile', customerController.getProfile);
router.put('/profile', customerController.updateProfile);
router.post('/emergency-contacts', customerController.addEmergencyContact);
router.delete('/emergency-contacts/:contactId', customerController.removeEmergencyContact);
router.post('/saved-addresses', customerController.addSavedAddress);
router.get('/bookings', customerController.getBookingHistory);

module.exports = router;
