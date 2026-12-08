const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const { User } = require('../src/models');
const { ROLES } = require('../src/constants/enums');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Doctor Adda End-to-End Backend Integration', () => {
  let adminToken;
  let customerToken;
  let customer2Token;
  let fleetOwnerToken;
  let fleetOwnerId;
  let singleOwnerToken;
  let singleOwnerId;
  let driverToken;
  let driverId;
  let ambulanceId;
  let hospitalId;
  let bookingId;
  let paymentOrderId;
  let paymentId;

  test('1. Health check endpoint responds 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('2. Seed admin & login', async () => {
    const admin = new User({
      name: 'Super Admin',
      email: 'admin@doctoradda.com',
      phone: '+919999999999',
      role: ROLES.ADMIN,
      isPhoneVerified: true,
    });
    await admin.setPassword('Admin@123456');
    await admin.save();

    const res = await request(app).post('/api/v1/auth/login').send({
      identifier: 'admin@doctoradda.com',
      password: 'Admin@123456',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    adminToken = res.body.data.accessToken;
  });

  test('3. Register Customer, Single Owner, and Fleet Owner', async () => {
    const custRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Rahul Customer',
      phone: '+919811111111',
      email: 'rahul@test.com',
      password: 'Password@123',
      role: 'customer',
    });
    expect(custRes.status).toBe(201);
    customerToken = custRes.body.data.accessToken;

    const cust2Res = await request(app).post('/api/v1/auth/register').send({
      name: 'Other Customer',
      phone: '+919811111112',
      email: 'other@test.com',
      password: 'Password@123',
      role: 'customer',
    });
    expect(cust2Res.status).toBe(201);
    customer2Token = cust2Res.body.data.accessToken;

    const singleRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Vikram Single Owner',
      phone: '+919822222222',
      email: 'vikram@test.com',
      password: 'Password@123',
      role: 'single_owner',
      ambulanceType: 'BLS',
      vehicleRegistrationNumber: 'DL01AA1111',
    });
    expect(singleRes.status).toBe(201);
    singleOwnerToken = singleRes.body.data.accessToken;
    singleOwnerId = singleRes.body.data.profile._id;

    // Single owner cannot register a second ambulance
    const secondAmbFail = await request(app)
      .post('/api/v1/ambulances')
      .set('Authorization', `Bearer ${singleOwnerToken}`)
      .send({
        registrationNumber: 'DL01AA2222',
        ambulanceType: 'ALS',
      });
    expect(secondAmbFail.status).toBe(400);

    const fleetRes = await request(app).post('/api/v1/auth/register').send({
      name: 'City Care Fleet',
      phone: '+919833333333',
      email: 'fleet@test.com',
      password: 'Password@123',
      role: 'fleet_owner',
      businessName: 'City Care Hospitals Pvt Ltd',
      registrationNumber: 'HOSP-9001',
    });
    expect(fleetRes.status).toBe(201);
    fleetOwnerToken = fleetRes.body.data.accessToken;
    fleetOwnerId = fleetRes.body.data.profile._id;
  });

  test('4. Auth OTP flow + retry limits', async () => {
    const sendRes = await request(app).post('/api/v1/otp/send').send({
      phone: '+919811111111',
      purpose: 'auth_login',
    });
    expect(sendRes.status).toBe(200);
    const validOtp = sendRes.body.data.otp;
    expect(validOtp).toHaveLength(6);

    const badVerify = await request(app).post('/api/v1/auth/login-otp').send({
      phone: '+919811111111',
      otp: '000000',
    });
    expect(badVerify.status).toBe(400);

    const okLogin = await request(app).post('/api/v1/auth/login-otp').send({
      phone: '+919811111111',
      otp: validOtp,
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.accessToken).toBeDefined();
  });

  test('5. Fleet Owner registers Hospital, Ambulance, Driver & assigns Driver', async () => {
    const hospRes = await request(app)
      .post('/api/v1/hospitals')
      .set('Authorization', `Bearer ${fleetOwnerToken}`)
      .send({
        name: 'City Care Trauma Center',
        registrationNumber: 'REG-CC-100',
        hospitalType: 'trauma_center',
        phone: '+911122334455',
        address: {
          line1: 'MG Road',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110001',
        },
        lat: 28.6139,
        lng: 77.209,
        emergencyBeds: 30,
      });
    expect(hospRes.status).toBe(201);
    hospitalId = hospRes.body.data._id;

    const ambRes = await request(app)
      .post('/api/v1/ambulances')
      .set('Authorization', `Bearer ${fleetOwnerToken}`)
      .send({
        registrationNumber: 'DL02IC9999',
        ambulanceType: 'ICU',
        hospitalId,
        vehicleMake: 'Force',
        vehicleModel: 'Traveller ICU',
        vehicleYear: 2024,
        equipmentList: ['Ventilator', 'Defibrillator'],
        lat: 28.62,
        lng: 77.21,
      });
    expect(ambRes.status).toBe(201);
    ambulanceId = ambRes.body.data._id;

    const drvRes = await request(app)
      .post('/api/v1/fleet/drivers')
      .set('Authorization', `Bearer ${fleetOwnerToken}`)
      .send({
        name: 'Ramesh Driver',
        phone: '+919844444444',
        password: 'Password@123',
        licenseNumber: 'DL0420210009999',
        hospitalId,
      });
    expect(drvRes.status).toBe(201);
    driverId = drvRes.body.data._id;

    const assignRes = await request(app)
      .post('/api/v1/fleet/assign-driver')
      .set('Authorization', `Bearer ${fleetOwnerToken}`)
      .send({ driverId, ambulanceId });
    expect(assignRes.status).toBe(200);

    const drvLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: '+919844444444',
      password: 'Password@123',
    });
    expect(drvLogin.status).toBe(200);
    driverToken = drvLogin.body.data.accessToken;
  });

  test('6. Admin verifies Owner, Hospital, Ambulance, and Driver', async () => {
    const vOwner = await request(app)
      .patch(`/api/v1/admin/owners/${fleetOwnerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved', remarks: 'Verified' });
    expect(vOwner.status).toBe(200);

    const vHosp = await request(app)
      .patch(`/api/v1/admin/hospitals/${hospitalId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved', remarks: 'Verified' });
    expect(vHosp.status).toBe(200);

    const vAmb = await request(app)
      .patch(`/api/v1/admin/ambulances/${ambulanceId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved', remarks: 'RC & Insurance OK' });
    expect(vAmb.status).toBe(200);

    const vDrv = await request(app)
      .patch(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved', remarks: 'DL OK' });
    expect(vDrv.status).toBe(200);

    // Also verify single owner
    await request(app)
      .patch(`/api/v1/admin/owners/${singleOwnerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved' });
  });

  test('7. Driver goes online, Customer searches nearby & books ambulance', async () => {
    const onlineRes = await request(app)
      .patch('/api/v1/drivers/status')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ isOnline: true, lat: 28.625, lng: 77.212 });
    expect(onlineRes.status).toBe(200);
    expect(onlineRes.body.data.isOnline).toBe(true);

    const nearbyRes = await request(app)
      .get('/api/v1/ambulances/nearby?lat=28.6315&lng=77.2167&destLat=28.5672&destLng=77.2100&ambulanceType=ICU&radiusKm=20')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(nearbyRes.status).toBe(200);
    expect(nearbyRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(nearbyRes.body.data[0].estimatedFare.totalFare).toBeGreaterThan(0);

    const estRes = await request(app)
      .post('/api/v1/bookings/estimate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickup: { lat: 28.6315, lng: 77.2167 },
        destination: { lat: 28.5672, lng: 77.21 },
        ambulanceType: 'ICU',
      });
    expect(estRes.status).toBe(200);
    expect(estRes.body.data.fareBreakdown.totalFare).toBeGreaterThan(0);

    const bookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        ambulanceType: 'ICU',
        assignmentMode: 'auto',
        paymentMethod: 'online',
        pickup: { address: 'Connaught Place', lat: 28.6315, lng: 77.2167 },
        destination: { address: 'AIIMS Hospital', lat: 28.5672, lng: 77.21 },
      });
    expect(bookRes.status).toBe(201);
    bookingId = bookRes.body.data._id;
    expect(bookRes.body.data.status).toBe('Pending');
  });

  test('8. Unauthorized customer cannot access booking or live location', async () => {
    const unauthBooking = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(unauthBooking.status).toBe(403);

    const unauthLoc = await request(app)
      .get(`/api/v1/locations/booking/${bookingId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(unauthLoc.status).toBe(403);
  });

  test('9. Full booking lifecycle: Accept -> Arriving -> Arrived -> OTP Verify -> Trip Started -> Completed', async () => {
    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('Driver Assigned');

    // Driver updates live location
    const locRes = await request(app)
      .post('/api/v1/locations/driver')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ lat: 28.628, lng: 77.214, heading: 120, bookingId });
    expect(locRes.status).toBe(200);

    // Authorized customer tracks live location & ETA
    const trackRes = await request(app)
      .get(`/api/v1/locations/booking/${bookingId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.eta.durationMin).toBeGreaterThan(0);

    // Arriving
    const arrivingRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Arriving' });
    expect(arrivingRes.status).toBe(200);

    // Cannot start trip before Arrived + OTP Verified
    const skipOtpFail = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Trip Started' });
    expect(skipOtpFail.status).toBe(400);

    // Arrived (automatically generates pickup OTP)
    const arrivedRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Arrived' });
    expect(arrivedRes.status).toBe(200);
    const pickupOtp = arrivedRes.body.data.pickupOtp.otp;
    expect(pickupOtp).toHaveLength(6);

    // Verify pickup OTP
    const verifyOtpRes = await request(app)
      .post('/api/v1/otp/booking/verify-pickup')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ bookingId, otp: pickupOtp });
    expect(verifyOtpRes.status).toBe(200);
    expect(verifyOtpRes.body.data.status).toBe('OTP Verified');

    // Start trip
    const startRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Trip Started' });
    expect(startRes.status).toBe(200);

    // Complete trip
    const completeRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Completed', actualDistanceKm: 9.5, actualDurationMin: 22 });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.booking.status).toBe('Completed');

    // Customer rates trip
    const rateRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/rate`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ score: 5, review: 'Fast and safe ICU transfer' });
    expect(rateRes.status).toBe(200);
  });

  test('10. Razorpay payment initiation, signature verification, dashboards & admin reports', async () => {
    const initRes = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, method: 'online' });
    expect(initRes.status).toBe(201);
    paymentOrderId = initRes.body.data.gatewayOrder.orderId;
    paymentId = initRes.body.data.payment._id;

    const fakeGatewayPaymentId = 'pay_sim_987654321';
    const simSignature = crypto
      .createHmac('sha256', 'sim_secret')
      .update(`${paymentOrderId}|${fakeGatewayPaymentId}`)
      .digest('hex');

    const verifyPayRes = await request(app)
      .post('/api/v1/payments/verify-razorpay')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        bookingId,
        razorpayOrderId: paymentOrderId,
        razorpayPaymentId: fakeGatewayPaymentId,
        razorpaySignature: simSignature,
      });
    expect(verifyPayRes.status).toBe(200);
    expect(verifyPayRes.body.data.status).toBe('paid');

    // Owner dashboard
    const ownerDash = await request(app)
      .get('/api/v1/dashboards/owner')
      .set('Authorization', `Bearer ${fleetOwnerToken}`);
    expect(ownerDash.status).toBe(200);
    expect(ownerDash.body.data.bookings.completed).toBe(1);
    expect(ownerDash.body.data.revenue.totalRevenue).toBeGreaterThan(0);

    // Fleet dashboard
    const fleetDash = await request(app)
      .get('/api/v1/dashboards/fleet')
      .set('Authorization', `Bearer ${fleetOwnerToken}`);
    expect(fleetDash.status).toBe(200);
    expect(fleetDash.body.data.summary.totalDrivers).toBe(1);
    expect(fleetDash.body.data.summary.totalVehicles).toBe(1);

    // Driver earnings
    const drvEarn = await request(app)
      .get('/api/v1/drivers/earnings')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvEarn.status).toBe(200);
    expect(drvEarn.body.data.summary.totalTrips).toBe(1);

    // Admin reports
    const adminRep = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRep.status).toBe(200);
    expect(adminRep.body.data.financials.paidTransactions).toBe(1);

    // Admin refund
    const refundRes = await request(app)
      .post(`/api/v1/payments/${paymentId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Test partial refund', amount: 100 });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.data.status).toBe('partially_refunded');

    // Admin suspend user & verify blocked access
    const custMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customer2Token}`);
    const cust2UserId = custMe.body.data.user._id;

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${cust2UserId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: true, reason: 'Policy violation' });
    expect(suspendRes.status).toBe(200);

    const blockedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(blockedMe.status).toBe(403);
  });
});
