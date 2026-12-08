const env = require('../config/env');
const logger = require('../config/logger');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES } = require('../constants/enums');
const { User, PlatformSetting } = require('../models');

const seed = async () => {
  await connectDB();

  // Ensure global platform settings exist
  await PlatformSetting.getGlobal();

  // Create initial Admin account if it does not exist
  let admin = await User.findOne({ role: ROLES.ADMIN });
  if (!admin) {
    admin = new User({
      name: env.adminSeed.name,
      email: env.adminSeed.email,
      phone: env.adminSeed.phone,
      role: ROLES.ADMIN,
      isPhoneVerified: true,
      isEmailVerified: true,
    });
    await admin.setPassword(env.adminSeed.password);
    await admin.save();
    logger.info(`Initial Admin seeded: ${admin.email} / ${admin.phone}`);
  } else {
    logger.info(`Admin already exists: ${admin.email}`);
  }

  await disconnectDB();
};

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error('Seed failed', { error: err.message });
    process.exit(1);
  });
