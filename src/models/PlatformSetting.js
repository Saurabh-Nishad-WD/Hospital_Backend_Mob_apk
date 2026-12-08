const mongoose = require('mongoose');
const { DEFAULT_FARES } = require('../constants/enums');
const env = require('../config/env');

const platformSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'global',
    },
    defaultCommissionPercent: {
      type: Number,
      default: env.platform.defaultCommissionPercent,
      min: 0,
      max: 100,
    },
    searchRadiusKm: {
      type: Number,
      default: env.platform.defaultSearchRadiusKm,
      min: 1,
      max: 200,
    },
    cancellationFee: {
      type: Number,
      default: 100,
      min: 0,
    },
    taxPercent: {
      type: Number,
      default: 5,
      min: 0,
      max: 50,
    },
    fareRates: {
      type: mongoose.Schema.Types.Mixed,
      default: DEFAULT_FARES,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

platformSettingSchema.statics.getGlobal = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) {
    doc = await this.create({ key: 'global' });
  }
  return doc;
};

module.exports = mongoose.model('PlatformSetting', platformSettingSchema);
