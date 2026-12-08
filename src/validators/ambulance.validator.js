const Joi = require('joi');
const { AMBULANCE_TYPES, AMBULANCE_AVAILABILITY } = require('../constants/enums');

const registerAmbulanceSchema = Joi.object({
  registrationNumber: Joi.string().trim().min(4).max(30).required(),
  ambulanceType: Joi.string()
    .valid(...AMBULANCE_TYPES)
    .required(),
  hospitalId: Joi.string().hex().length(24).optional().allow(null, ''),
  vehicleMake: Joi.string().trim().max(80).optional(),
  vehicleModel: Joi.string().trim().max(80).optional(),
  vehicleYear: Joi.number().integer().min(1990).max(2100).optional(),
  equipmentList: Joi.array().items(Joi.string().trim()).optional(),
  baseFare: Joi.number().min(0).optional(),
  perKmRate: Joi.number().min(0).optional(),
  perMinRate: Joi.number().min(0).optional(),
  rcNumber: Joi.string().trim().optional(),
  insurancePolicyNumber: Joi.string().trim().optional(),
  permitNumber: Joi.string().trim().optional(),
  lat: Joi.number().min(-90).max(90).optional(),
  lng: Joi.number().min(-180).max(180).optional(),
});

const updateAvailabilitySchema = Joi.object({
  availabilityStatus: Joi.string()
    .valid(...AMBULANCE_AVAILABILITY)
    .required(),
  isOnline: Joi.boolean().optional(),
});

const nearbySearchSchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
  destLat: Joi.number().min(-90).max(90).optional(),
  destLng: Joi.number().min(-180).max(180).optional(),
  ambulanceType: Joi.string()
    .valid(...AMBULANCE_TYPES)
    .optional(),
  radiusKm: Joi.number().min(1).max(200).default(15),
});

module.exports = {
  registerAmbulanceSchema,
  updateAvailabilitySchema,
  nearbySearchSchema,
};
