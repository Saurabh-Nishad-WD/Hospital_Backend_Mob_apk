const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const parseList = (val, fallback = []) => {
  if (!val) return fallback;
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: parseInt(process.env.PORT || '5000', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  clientUrls: parseList(process.env.CLIENT_URLS, ['*']),

  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/doctor_adda',

  jwt: {
    secret: process.env.JWT_SECRET || 'dev_doctor_adda_jwt_secret_change_in_prod',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET || 'dev_doctor_adda_refresh_secret_change_in_prod',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },

  otp: {
    expiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10),
    maxRetries: parseInt(process.env.OTP_MAX_RETRIES || '5', 10),
    exposeInResponse:
      process.env.OTP_EXPOSE_IN_RESPONSE !== undefined
        ? process.env.OTP_EXPOSE_IN_RESPONSE === 'true'
        : process.env.NODE_ENV !== 'production',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    maxSizeMb: parseInt(process.env.UPLOAD_MAX_SIZE_MB || '10', 10),
  },

  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  platform: {
    defaultCommissionPercent: parseFloat(process.env.DEFAULT_COMMISSION_PERCENT || '15'),
    defaultSearchRadiusKm: parseFloat(process.env.DEFAULT_SEARCH_RADIUS_KM || '15'),
  },

  adminSeed: {
    name: process.env.ADMIN_NAME || 'Super Admin',
    email: process.env.ADMIN_EMAIL || 'admin@doctoradda.com',
    phone: process.env.ADMIN_PHONE || '+919999999999',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
  },
};

if (env.isProd && (!process.env.JWT_SECRET || !process.env.MONGO_URI)) {
  throw new Error('Production requires JWT_SECRET and MONGO_URI environment variables.');
}

module.exports = env;
