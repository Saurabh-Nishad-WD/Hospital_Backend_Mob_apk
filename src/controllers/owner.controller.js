const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnerProfileForUser } = require('../utils/access');
const { uploadFile } = require('../services/storage.service');
const { OwnerProfile, User, Ambulance } = require('../models');

const getProfile = asyncHandler(async (req, res) => {
  const owner = await OwnerProfile.findOne({ user: req.user._id }).populate('user');
  if (!owner) {
    throw new ApiError(404, 'Owner profile not found.');
  }

  const ambulances = await Ambulance.find({ owner: owner._id }).populate({
    path: 'assignedDriver',
    populate: { path: 'user', select: 'name phone' },
  });

  return ApiResponse.success(res, {
    message: 'Owner profile fetched.',
    data: { owner, ambulances },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const { name, email, businessName, registrationNumber, gstNumber, address } = req.body;

  if (name || email) {
    await User.findByIdAndUpdate(req.user._id, {
      ...(name ? { name } : {}),
      ...(email ? { email: email.toLowerCase() } : {}),
    });
  }

  if (businessName !== undefined) owner.businessName = businessName;
  if (registrationNumber !== undefined) owner.registrationNumber = registrationNumber;
  if (gstNumber !== undefined) owner.gstNumber = gstNumber;
  if (address) owner.address = { ...owner.address, ...address };

  await owner.save();
  const populated = await OwnerProfile.findById(owner._id).populate('user');

  return ApiResponse.success(res, {
    message: 'Owner profile updated.',
    data: populated,
  });
});

const updateBankDetails = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const { accountHolderName, accountNumber, ifscCode, bankName, upiId } = req.body;

  owner.bankDetails = {
    accountHolderName: accountHolderName || owner.bankDetails.accountHolderName,
    accountNumber: accountNumber || owner.bankDetails.accountNumber,
    ifscCode: ifscCode || owner.bankDetails.ifscCode,
    bankName: bankName || owner.bankDetails.bankName,
    upiId: upiId || owner.bankDetails.upiId,
  };
  await owner.save();

  return ApiResponse.success(res, {
    message: 'Bank and payout details updated.',
    data: owner.bankDetails,
  });
});

const uploadDocuments = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const files = req.files || {};
  const docTypes = ['identityProof', 'panCard', 'businessLicense', 'gstCertificate'];

  let uploadedAny = false;
  for (const field of docTypes) {
    if (files[field] && files[field][0]) {
      const uploaded = await uploadFile(files[field][0], `doctor_adda/owners/${owner._id}`);
      owner.documents[field] = {
        url: uploaded.url,
        publicId: uploaded.publicId,
        documentNumber: req.body[`${field}Number`] || owner.documents[field]?.documentNumber || '',
        uploadedAt: new Date(),
      };
      uploadedAny = true;
    }
  }

  if (!uploadedAny && req.body.documentUrl && req.body.documentType) {
    if (!docTypes.includes(req.body.documentType)) {
      throw new ApiError(422, `Invalid documentType. Allowed: ${docTypes.join(', ')}`);
    }
    owner.documents[req.body.documentType] = {
      url: req.body.documentUrl,
      publicId: '',
      documentNumber: req.body.documentNumber || '',
      uploadedAt: new Date(),
    };
    uploadedAny = true;
  }

  if (!uploadedAny) {
    throw new ApiError(400, 'Please upload at least one document file or URL.');
  }

  if (owner.verificationStatus === 'rejected') {
    owner.verificationStatus = 'pending';
  }
  await owner.save();

  return ApiResponse.success(res, {
    message: 'Owner documents uploaded successfully.',
    data: owner.documents,
  });
});

module.exports = {
  getProfile,
  updateProfile,
  updateBankDetails,
  uploadDocuments,
};
