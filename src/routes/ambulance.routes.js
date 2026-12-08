const express = require('express');
const ambulanceController = require('../controllers/ambulance.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { upload } = require('../middlewares/upload');
const validate = require('../middlewares/validate');
const { ROLES } = require('../constants/enums');
const {
  registerAmbulanceSchema,
  updateAvailabilitySchema,
  nearbySearchSchema,
} = require('../validators/ambulance.validator');

const router = express.Router();

router.get(
  '/nearby',
  authenticate,
  validate(nearbySearchSchema, 'query'),
  ambulanceController.searchNearbyAmbulances
);

router.post(
  '/',
  authenticate,
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  validate(registerAmbulanceSchema),
  ambulanceController.registerAmbulance
);

router.get(
  '/my',
  authenticate,
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  ambulanceController.getMyAmbulances
);

router.get(
  '/:id',
  authenticate,
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER, ROLES.ADMIN),
  ambulanceController.getAmbulanceById
);

router.post(
  '/:id/documents',
  authenticate,
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  upload.fields([
    { name: 'rc', maxCount: 1 },
    { name: 'insurance', maxCount: 1 },
    { name: 'permit', maxCount: 1 },
    { name: 'fitness', maxCount: 1 },
  ]),
  ambulanceController.uploadAmbulanceDocuments
);

router.patch(
  '/:id/availability',
  authenticate,
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  validate(updateAvailabilitySchema),
  ambulanceController.updateAvailability
);

module.exports = router;
