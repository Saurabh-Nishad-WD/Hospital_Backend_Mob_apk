const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const env = require('../config/env');
const { razorpayInstance, isConfigured } = require('../config/razorpay');
const { DEFAULT_FARES } = require('../constants/enums');
const { PlatformSetting } = require('../models');

const calculateFareBreakdown = async ({
  ambulanceType,
  distanceKm,
  durationMin,
  ambulance = null,
  ownerProfile = null,
}) => {
  const settings = await PlatformSetting.getGlobal();
  const typeDefaults =
    (settings.fareRates && settings.fareRates[ambulanceType]) ||
    DEFAULT_FARES[ambulanceType] ||
    DEFAULT_FARES.BLS;

  const baseFare = ambulance?.baseFare ?? typeDefaults.baseFare;
  const perKmRate = ambulance?.perKmRate ?? typeDefaults.perKmRate;
  const perMinRate = ambulance?.perMinRate ?? typeDefaults.perMinRate;

  const distanceFare = Number((distanceKm * perKmRate).toFixed(2));
  const timeFare = Number((durationMin * perMinRate).toFixed(2));
  const subtotal = Number((baseFare + distanceFare + timeFare).toFixed(2));
  const taxAmount = Number(((subtotal * (settings.taxPercent || 0)) / 100).toFixed(2));
  const totalFare = Number((subtotal + taxAmount).toFixed(2));

  const commissionRate =
    ownerProfile?.commissionRateOverride ?? settings.defaultCommissionPercent ?? 15;
  const platformCommissionAmount = Number(((totalFare * commissionRate) / 100).toFixed(2));
  const ownerEarningAmount = Number((totalFare - platformCommissionAmount).toFixed(2));

  return {
    baseFare,
    distanceFare,
    timeFare,
    surgeMultiplier: 1,
    taxAmount,
    discountAmount: 0,
    totalFare,
    platformCommissionRate: commissionRate,
    platformCommissionAmount,
    ownerEarningAmount,
  };
};

const createGatewayOrder = async ({ amountInInr, receipt, notes = {} }) => {
  const amountPaise = Math.round(amountInInr * 100);

  if (isConfigured && razorpayInstance) {
    const order = await razorpayInstance.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes,
    });
    return {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: env.razorpay.keyId,
      mode: 'live',
    };
  }

  return {
    orderId: `order_sim_${uuidv4().replace(/-/g, '').slice(0, 14)}`,
    amount: amountPaise,
    currency: 'INR',
    keyId: env.razorpay.keyId || 'rzp_test_simulated',
    mode: 'simulated',
  };
};

const verifyRazorpaySignature = ({ orderId, paymentId, signature }) => {
  if (!env.razorpay.keySecret) {
    // In simulated dev/test mode without Razorpay secret, accept deterministic HMAC with fallback secret
    const expectedSim = crypto
      .createHmac('sha256', 'sim_secret')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return signature === expectedSim || signature === 'simulated_valid_signature';
  }

  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return expected === signature;
};

const verifyWebhookSignature = (rawBody, signature) => {
  const secret = env.razorpay.webhookSecret || 'sim_webhook_secret';
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return expected === signature;
};

module.exports = {
  calculateFareBreakdown,
  createGatewayOrder,
  verifyRazorpaySignature,
  verifyWebhookSignature,
};
