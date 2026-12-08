const express = require('express');
const ownerController = require('../controllers/owner.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { upload } = require('../middlewares/upload');
const { ROLES } = require('../constants/enums');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER));

router.get('/profile', ownerController.getProfile);
router.put('/profile', ownerController.updateProfile);
router.put('/bank-details', ownerController.updateBankDetails);
router.post(
  '/documents',
  upload.fields([
    { name: 'identityProof', maxCount: 1 },
    { name: 'panCard', maxCount: 1 },
    { name: 'businessLicense', maxCount: 1 },
    { name: 'gstCertificate', maxCount: 1 },
  ]),
  ownerController.uploadDocuments
);

module.exports = router;
