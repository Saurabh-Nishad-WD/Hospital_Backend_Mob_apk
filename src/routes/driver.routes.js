const express = require('express');
const driverController = require('../controllers/driver.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { upload } = require('../middlewares/upload');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.use(authenticate, authorize(ROLES.DRIVER));

router.get('/profile', driverController.getProfile);
router.put('/profile', driverController.updateProfile);
router.post(
  '/documents',
  upload.fields([
    { name: 'license', maxCount: 1 },
    { name: 'policeVerification', maxCount: 1 },
  ]),
  driverController.uploadLicense
);
router.patch('/status', driverController.toggleOnlineStatus);
router.get('/trips', driverController.getTripHistory);
router.get('/earnings', driverController.getEarningsHistory);

module.exports = router;
