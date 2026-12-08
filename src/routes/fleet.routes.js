const express = require('express');
const fleetController = require('../controllers/fleet.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.use(authenticate, authorize(ROLES.FLEET_OWNER));

router.get('/overview', fleetController.getFleetOverview);
router.post('/drivers', fleetController.addFleetDriver);
router.get('/drivers', fleetController.getFleetDrivers);
router.post('/assign-driver', fleetController.assignDriverToAmbulance);
router.post('/unassign-driver/:ambulanceId', fleetController.unassignDriverFromAmbulance);

module.exports = router;
