const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.use(authenticate);

router.get(
  '/owner',
  authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER),
  dashboardController.getOwnerDashboard
);

router.get(
  '/fleet',
  authorize(ROLES.FLEET_OWNER),
  dashboardController.getFleetDashboard
);

module.exports = router;
