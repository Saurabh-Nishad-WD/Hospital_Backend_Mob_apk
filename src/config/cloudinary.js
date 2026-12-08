const cloudinary = require('cloudinary').v2;
const env = require('./env');
const logger = require('./logger');

const isConfigured = Boolean(
  env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
);

if (isConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
  logger.info('Cloudinary configured for media/document storage');
} else {
  logger.warn('Cloudinary credentials missing; using local uploads/ fallback storage');
}

module.exports = {
  cloudinary,
  isConfigured,
};
