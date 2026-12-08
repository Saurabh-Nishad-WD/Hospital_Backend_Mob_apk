const { v4: uuidv4 } = require('uuid');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const {
  ROLES,
  BOOKING_STATUSES,
  BOOKING_STATUS_FLOW,
} = require('../constants/enums');
const {
  assertBookingParticipant,
  getOwnerProfileForUser,
  getDriverProfileForUser,
} = require('../utils/access');
const { calculateRouteMetrics } = require('../services/maps.service');
const { calculateFareBreakdown } = require('../services/payment.service');
const otpService = require('../services/otp.service');
const { emitToRoom, notifyUser } = require('../services/notification.service');
const {
  Booking,
  Ambulance,
  DriverProfile,
  OwnerProfile,
  CustomerProfile,
} = require('../models');

const generateBookingCode = () =>
  `DA-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${uuidv4()
    .slice(0, 6)
    .toUpperCase()}`;

const estimateFare = asyncHandler(async (req, res) => {
  const { pickup, destination, ambulanceType } = req.body;
  const metrics = await calculateRouteMetrics(
    [pickup.lng, pickup.lat],
    [destination.lng, destination.lat]
  );

  const fareBreakdown = await calculateFareBreakdown({
    ambulanceType,
    distanceKm: metrics.distanceKm,
    durationMin: metrics.durationMin,
  });

  return ApiResponse.success(res, {
    message: 'Fare and route estimate calculated.',
    data: {
      ambulanceType,
      ...metrics,
      fareBreakdown,
    },
  });
});

const createBooking = asyncHandler(async (req, res) => {
  const {
    ambulanceType,
    ambulanceId,
    assignmentMode,
    paymentMethod,
    pickup,
    destination,
    patientDetails,
  } = req.body;

  const metrics = await calculateRouteMetrics(
    [pickup.lng, pickup.lat],
    [destination.lng, destination.lat]
  );

  let selectedAmbulance = null;
  let ownerProfile = null;
  let assignedDriver = null;

  if (ambulanceId) {
    selectedAmbulance = await Ambulance.findOne({
      _id: ambulanceId,
      isActive: true,
      verificationStatus: 'approved',
      availabilityStatus: 'available',
    });
    if (!selectedAmbulance) {
      throw new ApiError(400, 'Selected ambulance is not available.');
    }
  } else if (assignmentMode === 'auto') {
    const nearby = await Ambulance.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [pickup.lng, pickup.lat] },
          distanceField: 'distanceMeters',
          maxDistance: 25 * 1000,
          spherical: true,
          query: {
            ambulanceType,
            isActive: true,
            verificationStatus: 'approved',
            availabilityStatus: 'available',
            isOnline: true,
          },
        },
      },
      { $limit: 1 },
    ]);
    if (nearby.length > 0) {
      selectedAmbulance = await Ambulance.findById(nearby[0]._id);
    }
  }

  if (selectedAmbulance) {
    ownerProfile = await OwnerProfile.findById(selectedAmbulance.owner);
    if (selectedAmbulance.assignedDriver) {
      assignedDriver = await DriverProfile.findById(selectedAmbulance.assignedDriver);
    }
  }

  const fareBreakdown = await calculateFareBreakdown({
    ambulanceType,
    distanceKm: metrics.distanceKm,
    durationMin: metrics.durationMin,
    ambulance: selectedAmbulance,
    ownerProfile,
  });

  const initialStatus = BOOKING_STATUSES.PENDING;

  const booking = await Booking.create({
    bookingCode: generateBookingCode(),
    customer: req.user._id,
    owner: ownerProfile ? ownerProfile._id : null,
    ambulance: selectedAmbulance ? selectedAmbulance._id : null,
    driver: assignedDriver ? assignedDriver._id : null,
    hospital: selectedAmbulance ? selectedAmbulance.hospital : null,
    ambulanceType,
    pickup: {
      address: pickup.address,
      landmark: pickup.landmark || '',
      contactName: pickup.contactName || req.user.name,
      contactPhone: pickup.contactPhone || req.user.phone,
      location: { type: 'Point', coordinates: [pickup.lng, pickup.lat] },
    },
    destination: {
      address: destination.address,
      landmark: destination.landmark || '',
      contactName: destination.contactName || '',
      contactPhone: destination.contactPhone || '',
      location: { type: 'Point', coordinates: [destination.lng, destination.lat] },
    },
    patientDetails: patientDetails || {},
    status: initialStatus,
    statusHistory: [
      {
        status: initialStatus,
        updatedBy: req.user._id,
        note: 'Booking created by customer',
      },
    ],
    assignmentMode,
    estimatedDistanceKm: metrics.distanceKm,
    estimatedDurationMin: metrics.durationMin,
    fareBreakdown,
    paymentMethod,
  });

  await CustomerProfile.findOneAndUpdate(
    { user: req.user._id },
    { $inc: { totalBookings: 1 } }
  );

  // Notify candidate owner & driver in real-time
  if (ownerProfile) {
    emitToRoom(`owner:${ownerProfile._id.toString()}`, 'booking:new', { booking });
    await notifyUser({
      userId: ownerProfile.user,
      title: 'New Ambulance Booking Request',
      body: `Booking ${booking.bookingCode} (${ambulanceType}) from ${pickup.address}`,
      type: 'booking_new',
      data: { bookingId: booking._id, bookingCode: booking.bookingCode },
    });
  }
  if (assignedDriver) {
    emitToRoom(`driver:${assignedDriver._id.toString()}`, 'booking:new', { booking });
    await notifyUser({
      userId: assignedDriver.user,
      title: 'New Ride Request',
      body: `Pickup at ${pickup.address}`,
      type: 'booking_new',
      data: { bookingId: booking._id, bookingCode: booking.bookingCode },
    });
  }

  return ApiResponse.created(res, {
    message: 'Ambulance booking created successfully.',
    data: booking,
  });
});

const getMyBookings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};

  if (req.user.role === ROLES.CUSTOMER) {
    filter.customer = req.user._id;
  } else if (req.user.role === ROLES.DRIVER) {
    const driver = await getDriverProfileForUser(req.user._id);
    filter.$or = [{ driver: driver._id }, { status: BOOKING_STATUSES.PENDING, driver: null }];
  } else if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(req.user.role)) {
    const owner = await getOwnerProfileForUser(req.user._id);
    filter.owner = owner._id;
  }

  if (req.query.status) {
    filter.status = req.query.status;
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('customer', 'name phone')
      .populate('ambulance', 'registrationNumber ambulanceType availabilityStatus')
      .populate({
        path: 'driver',
        populate: { path: 'user', select: 'name phone' },
      }),
    Booking.countDocuments(filter),
  ]);

  return ApiResponse.success(res, {
    message: 'Bookings fetched successfully.',
    data: bookings,
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const getBookingById = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('customer', 'name phone email')
    .populate('owner', 'businessName ownerType')
    .populate('ambulance', 'registrationNumber ambulanceType currentLocation vehicleModel')
    .populate({
      path: 'driver',
      populate: { path: 'user', select: 'name phone avatarUrl' },
    })
    .populate('hospital', 'name address phone');

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  await assertBookingParticipant(req.user, booking);

  return ApiResponse.success(res, {
    message: 'Booking details fetched.',
    data: booking,
  });
});

const acceptBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  if (booking.status !== BOOKING_STATUSES.PENDING) {
    throw new ApiError(400, `Cannot accept booking in status "${booking.status}".`);
  }

  if (req.user.role === ROLES.DRIVER) {
    const driver = await getDriverProfileForUser(req.user._id);
    if (driver.verificationStatus !== 'approved') {
      throw new ApiError(403, 'Driver is not verified to accept bookings.');
    }
    if (!driver.assignedAmbulance) {
      throw new ApiError(400, 'Driver does not have an assigned ambulance.');
    }
    const ambulance = await Ambulance.findById(driver.assignedAmbulance);
    if (!ambulance || ambulance.availabilityStatus !== 'available') {
      throw new ApiError(400, 'Assigned ambulance is not available.');
    }

    booking.driver = driver._id;
    booking.ambulance = ambulance._id;
    booking.owner = ambulance.owner;
    booking.status = BOOKING_STATUSES.DRIVER_ASSIGNED;
    booking.statusHistory.push({
      status: BOOKING_STATUSES.DRIVER_ASSIGNED,
      updatedBy: req.user._id,
      note: 'Booking accepted by driver',
    });

    driver.dutyStatus = 'on_trip';
    ambulance.availabilityStatus = 'busy';
    await Promise.all([booking.save(), driver.save(), ambulance.save()]);
  } else if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(req.user.role)) {
    const owner = await getOwnerProfileForUser(req.user._id);
    if (booking.owner && booking.owner.toString() !== owner._id.toString()) {
      throw new ApiError(403, 'Booking belongs to another owner.');
    }
    booking.owner = owner._id;
    booking.status = BOOKING_STATUSES.ACCEPTED;
    booking.statusHistory.push({
      status: BOOKING_STATUSES.ACCEPTED,
      updatedBy: req.user._id,
      note: 'Booking accepted by owner',
    });
    await booking.save();
  } else {
    throw new ApiError(403, 'Only driver or owner can accept bookings.');
  }

  emitToRoom(`booking:${booking._id.toString()}`, 'booking:status:updated', {
    bookingId: booking._id,
    status: booking.status,
  });
  await notifyUser({
    userId: booking.customer,
    title: 'Booking Accepted',
    body: `Your booking ${booking.bookingCode} is now ${booking.status}.`,
    type: 'booking_update',
    data: { bookingId: booking._id, status: booking.status },
  });

  return ApiResponse.success(res, {
    message: `Booking status updated to ${booking.status}.`,
    data: booking,
  });
});

const rejectBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  if (booking.status !== BOOKING_STATUSES.PENDING) {
    throw new ApiError(400, 'Only pending bookings can be rejected.');
  }

  if (req.user.role === ROLES.DRIVER) {
    const driver = await getDriverProfileForUser(req.user._id);
    if (!booking.rejectedByDrivers.some((id) => id.toString() === driver._id.toString())) {
      booking.rejectedByDrivers.push(driver._id);
    }
    if (booking.driver && booking.driver.toString() === driver._id.toString()) {
      booking.driver = null;
    }
    await booking.save();
  } else if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(req.user.role)) {
    const owner = await getOwnerProfileForUser(req.user._id);
    if (booking.owner && booking.owner.toString() !== owner._id.toString()) {
      throw new ApiError(403, 'Booking belongs to another owner.');
    }
    booking.owner = null;
    booking.ambulance = null;
    booking.driver = null;
    await booking.save();
  }

  return ApiResponse.success(res, {
    message: 'Booking rejected. Remains open for reassignment.',
    data: booking,
  });
});

const assignDriver = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  if (![BOOKING_STATUSES.PENDING, BOOKING_STATUSES.ACCEPTED].includes(booking.status)) {
    throw new ApiError(400, `Cannot assign driver when booking is "${booking.status}".`);
  }

  const { driverId, ambulanceId } = req.body;
  const driver = await DriverProfile.findById(driverId);
  if (!driver) throw new ApiError(404, 'Driver not found.');
  if (driver.verificationStatus !== 'approved') {
    throw new ApiError(400, 'Driver is not verified.');
  }

  if (req.user.role !== ROLES.ADMIN) {
    const owner = await getOwnerProfileForUser(req.user._id);
    if (!driver.owner || driver.owner.toString() !== owner._id.toString()) {
      throw new ApiError(403, 'Driver does not belong to your fleet.');
    }
    booking.owner = owner._id;
  }

  const targetAmbId = ambulanceId || driver.assignedAmbulance || booking.ambulance;
  if (!targetAmbId) {
    throw new ApiError(400, 'An ambulanceId is required to assign this driver.');
  }

  const ambulance = await Ambulance.findById(targetAmbId);
  if (!ambulance) throw new ApiError(404, 'Ambulance not found.');

  booking.driver = driver._id;
  booking.ambulance = ambulance._id;
  booking.owner = ambulance.owner;
  booking.assignmentMode = 'manual';
  booking.status = BOOKING_STATUSES.DRIVER_ASSIGNED;
  booking.statusHistory.push({
    status: BOOKING_STATUSES.DRIVER_ASSIGNED,
    updatedBy: req.user._id,
    note: 'Driver manually assigned to booking',
  });

  driver.dutyStatus = 'on_trip';
  ambulance.availabilityStatus = 'busy';

  await Promise.all([booking.save(), driver.save(), ambulance.save()]);

  emitToRoom(`driver:${driver._id.toString()}`, 'booking:driver:assigned', { booking });
  emitToRoom(`booking:${booking._id.toString()}`, 'booking:status:updated', {
    bookingId: booking._id,
    status: booking.status,
    driverId: driver._id,
    ambulanceId: ambulance._id,
  });

  await Promise.all([
    notifyUser({
      userId: driver.user,
      title: 'Trip Assigned',
      body: `You are assigned to booking ${booking.bookingCode}.`,
      type: 'driver_assigned',
      data: { bookingId: booking._id },
    }),
    notifyUser({
      userId: booking.customer,
      title: 'Driver Assigned',
      body: `Driver and ambulance (${ambulance.registrationNumber}) assigned to your booking.`,
      type: 'driver_assigned',
      data: { bookingId: booking._id },
    }),
  ]);

  return ApiResponse.success(res, {
    message: 'Driver assigned to booking.',
    data: booking,
  });
});

const updateBookingStatus = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);

  const { status: nextStatus, actualDistanceKm, actualDurationMin, note } = req.body;
  const allowedNext = BOOKING_STATUS_FLOW[booking.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from "${booking.status}" to "${nextStatus}".`
    );
  }

  // Only driver or admin can progress active trip statuses
  if (![ROLES.DRIVER, ROLES.ADMIN].includes(req.user.role)) {
    throw new ApiError(403, 'Only the assigned driver or admin can update trip progression.');
  }

  booking.status = nextStatus;
  booking.statusHistory.push({
    status: nextStatus,
    updatedBy: req.user._id,
    note: note || `Status updated to ${nextStatus}`,
  });

  let pickupOtpMeta = null;
  if (nextStatus === BOOKING_STATUSES.ARRIVED) {
    pickupOtpMeta = await otpService.createOtp({
      identifier: booking._id.toString(),
      purpose: 'trip_pickup',
      bookingId: booking._id,
    });
    await notifyUser({
      userId: booking.customer,
      title: 'Ambulance Arrived',
      body: pickupOtpMeta.otp
        ? `Your ambulance has arrived. Share Pickup OTP ${pickupOtpMeta.otp} to start the trip.`
        : `Your ambulance has arrived. Share your Pickup OTP with the driver.`,
      type: 'otp_alert',
      data: { bookingId: booking._id, otp: pickupOtpMeta.otp },
    });
  }

  if (nextStatus === BOOKING_STATUSES.TRIP_STARTED) {
    booking.tripStartedAt = new Date();
  }

  if (nextStatus === BOOKING_STATUSES.COMPLETED) {
    booking.tripCompletedAt = new Date();
    if (actualDistanceKm !== undefined) booking.actualDistanceKm = actualDistanceKm;
    if (actualDurationMin !== undefined) booking.actualDurationMin = actualDurationMin;

    // Recalculate final fare if actual distance/duration reported
    if (actualDistanceKm !== undefined || actualDurationMin !== undefined) {
      const [amb, own] = await Promise.all([
        booking.ambulance ? Ambulance.findById(booking.ambulance) : null,
        booking.owner ? OwnerProfile.findById(booking.owner) : null,
      ]);
      booking.fareBreakdown = await calculateFareBreakdown({
        ambulanceType: booking.ambulanceType,
        distanceKm: booking.actualDistanceKm ?? booking.estimatedDistanceKm,
        durationMin: booking.actualDurationMin ?? booking.estimatedDurationMin,
        ambulance: amb,
        ownerProfile: own,
      });
    }

    // Release driver and ambulance back to available
    if (booking.driver) {
      await DriverProfile.findByIdAndUpdate(booking.driver, {
        dutyStatus: 'available',
        $inc: {
          totalTrips: 1,
          totalEarnings: booking.fareBreakdown.ownerEarningAmount || 0,
        },
      });
    }
    if (booking.ambulance) {
      await Ambulance.findByIdAndUpdate(booking.ambulance, {
        availabilityStatus: 'available',
      });
    }
  }

  await booking.save();

  emitToRoom(`booking:${booking._id.toString()}`, 'booking:status:updated', {
    bookingId: booking._id,
    status: booking.status,
  });

  return ApiResponse.success(res, {
    message: `Booking updated to "${nextStatus}".`,
    data: {
      booking,
      ...(pickupOtpMeta ? { pickupOtp: pickupOtpMeta } : {}),
    },
  });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');

  await assertBookingParticipant(req.user, booking);

  const nonCancellable = [
    BOOKING_STATUSES.OTP_VERIFIED,
    BOOKING_STATUSES.TRIP_STARTED,
    BOOKING_STATUSES.COMPLETED,
    BOOKING_STATUSES.CANCELLED,
  ];
  if (nonCancellable.includes(booking.status)) {
    throw new ApiError(400, `Cannot cancel booking in status "${booking.status}".`);
  }

  const actorMap = {
    [ROLES.CUSTOMER]: 'customer',
    [ROLES.DRIVER]: 'driver',
    [ROLES.SINGLE_OWNER]: 'owner',
    [ROLES.FLEET_OWNER]: 'owner',
    [ROLES.ADMIN]: 'admin',
  };

  booking.status = BOOKING_STATUSES.CANCELLED;
  booking.cancelledBy = actorMap[req.user.role] || 'customer';
  booking.cancellationReason = req.body.reason;
  booking.cancelledAt = new Date();
  booking.statusHistory.push({
    status: BOOKING_STATUSES.CANCELLED,
    updatedBy: req.user._id,
    note: req.body.reason,
  });

  await booking.save();

  if (booking.driver) {
    await DriverProfile.findByIdAndUpdate(booking.driver, { dutyStatus: 'available' });
  }
  if (booking.ambulance) {
    await Ambulance.findByIdAndUpdate(booking.ambulance, { availabilityStatus: 'available' });
  }

  emitToRoom(`booking:${booking._id.toString()}`, 'booking:cancelled', {
    bookingId: booking._id,
    cancelledBy: booking.cancelledBy,
    reason: booking.cancellationReason,
  });

  return ApiResponse.success(res, {
    message: 'Booking cancelled successfully.',
    data: booking,
  });
});

const rateBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (booking.customer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Only the booking customer can rate the trip.');
  }
  if (booking.status !== BOOKING_STATUSES.COMPLETED) {
    throw new ApiError(400, 'Only completed bookings can be rated.');
  }
  if (booking.rating?.score) {
    throw new ApiError(400, 'Booking has already been rated.');
  }

  booking.rating = {
    score: req.body.score,
    review: req.body.review || '',
    ratedAt: new Date(),
  };
  await booking.save();

  if (booking.driver) {
    const driver = await DriverProfile.findById(booking.driver);
    if (driver) {
      const nextCount = driver.ratingCount + 1;
      const nextAvg = Number(
        ((driver.ratingAvg * driver.ratingCount + req.body.score) / nextCount).toFixed(2)
      );
      driver.ratingCount = nextCount;
      driver.ratingAvg = nextAvg;
      await driver.save();
    }
  }

  return ApiResponse.success(res, {
    message: 'Thank you for rating your trip.',
    data: booking.rating,
  });
});

module.exports = {
  estimateFare,
  createBooking,
  getMyBookings,
  getBookingById,
  acceptBooking,
  rejectBooking,
  assignDriver,
  updateBookingStatus,
  cancelBooking,
  rateBooking,
};
