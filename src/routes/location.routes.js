const express = require('express');
const locationController = require('../controllers/location.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { ROLES } = require('../constants/enums');
const { updateLocationSchema } = require('../validators/common.validator');

const router = express.Router();

router.use(authenticate);

router.post(
  '/driver',
  authorize(ROLES.DRIVER),
  validate(updateLocationSchema),
  locationController.updateDriverLocation
);

router.get('/booking/:bookingId', locationController.getBookingLiveLocation);

router.get(
  '/fleet',
  authorize(ROLES.FLEET_OWNER, ROLES.SINGLE_OWNER),
  locationController.getFleetLiveLocations
);

router.get('/distance-eta', locationController.calculateDistanceAndEta);

module.exports = router;
