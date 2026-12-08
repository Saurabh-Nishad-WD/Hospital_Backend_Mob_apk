const express = require('express');
const adminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES } = require('../constants/enums');
const { verifyEntitySchema, suspendUserSchema } = require('../validators/common.validator');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/customers', adminController.listCustomers);

router.get('/owners', adminController.listOwners);
router.patch('/owners/:id/verify', validate(verifyEntitySchema), adminController.verifyOwner);

router.get('/ambulances', adminController.listAmbulances);
router.patch(
  '/ambulances/:id/verify',
  validate(verifyEntitySchema),
  adminController.verifyAmbulance
);

router.get('/drivers', adminController.listDrivers);
router.patch('/drivers/:id/verify', validate(verifyEntitySchema), adminController.verifyDriver);

router.get('/hospitals', adminController.listHospitals);
router.patch(
  '/hospitals/:id/verify',
  validate(verifyEntitySchema),
  adminController.verifyHospital
);

router.get('/bookings', adminController.listAllBookings);
router.get('/payments', adminController.listAllPayments);

router.patch(
  '/users/:userId/suspend',
  validate(suspendUserSchema),
  adminController.toggleSuspendUser
);

router.get('/settings', adminController.getPlatformSettings);
router.put('/settings', adminController.updatePlatformSettings);

router.get('/reports', adminController.generateReports);

module.exports = router;
