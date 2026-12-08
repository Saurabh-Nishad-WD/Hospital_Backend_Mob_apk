const express = require('express');
const hospitalController = require('../controllers/hospital.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.get('/', authenticate, hospitalController.listNearbyHospitals);
router.get('/:id/ambulances', authenticate, hospitalController.getHospitalAmbulances);

router.post(
  '/',
  authenticate,
  authorize(ROLES.FLEET_OWNER),
  hospitalController.registerHospital
);
router.get(
  '/my',
  authenticate,
  authorize(ROLES.FLEET_OWNER),
  hospitalController.getMyHospitals
);
router.put(
  '/:id',
  authenticate,
  authorize(ROLES.FLEET_OWNER),
  hospitalController.updateHospital
);

module.exports = router;
