const Razorpay = require('razorpay');
const env = require('./env');
const logger = require('./logger');

const isConfigured = Boolean(env.razorpay.keyId && env.razorpay.keySecret);

let razorpayInstance = null;
if (isConfigured) {
  razorpayInstance = new Razorpay({
    key_id: env.razorpay.keyId,
    key_secret: env.razorpay.keySecret,
  });
  logger.info('Razorpay gateway configured');
} else {
  logger.warn('Razorpay keys missing; test/simulation order mode enabled');
}

module.exports = {
  razorpayInstance,
  isConfigured,
};
