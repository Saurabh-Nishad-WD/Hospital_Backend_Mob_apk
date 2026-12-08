const Joi = require('joi');
const { ROLES, AMBULANCE_TYPES } = require('../constants/enums');

const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  phone: Joi.string().trim().min(8).max(20).required(),
  email: Joi.string().trim().email().optional().allow(''),
  password: Joi.string().min(6).max(64).required(),
  role: Joi.string()
    .valid(ROLES.CUSTOMER, ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER, ROLES.DRIVER)
    .required(),
  businessName: Joi.string().trim().max(180).optional(),
  registrationNumber: Joi.string().trim().max(80).optional(),
  licenseNumber: Joi.string().trim().max(80).optional(),
  ambulanceType: Joi.string()
    .valid(...AMBULANCE_TYPES)
    .optional(),
  vehicleRegistrationNumber: Joi.string().trim().max(40).optional(),
});

const loginPasswordSchema = Joi.object({
  identifier: Joi.string().trim().required(), // email or phone
  password: Joi.string().required(),
  role: Joi.string().valid(...Object.values(ROLES)).optional(),
});

const loginOtpSchema = Joi.object({
  phone: Joi.string().trim().min(8).max(20).required(),
  otp: Joi.string().trim().length(6).required(),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).max(64).required(),
});

module.exports = {
  registerSchema,
  loginPasswordSchema,
  loginOtpSchema,
  refreshTokenSchema,
  changePasswordSchema,
};
