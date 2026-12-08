const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { assertBookingParticipant, getDriverProfileForUser, getOwnerProfileForUser } = require('../utils/access');
const { calculateRouteMetrics } = require('../services/maps.service');
const { emitToRoom } = require('../services/notification.service');
const { Ambulance, Booking } = require('../models');

const updateDriverLocation = asyncHandler(async (req, res) => {
  const driver = await getDriverProfileForUser(req.user._id);
  const { lat, lng, heading, bookingId } = req.body;

  const point = {
    type: 'Point',
    coordinates: [Number(lng), Number(lat)],
  };
  const now = new Date();

  driver.currentLocation = point;
  driver.heading = heading || 0;
  driver.lastLocationAt = now;
  await driver.save();

  let ambulance = null;
  if (driver.assignedAmbulance) {
    ambulance = await Ambulance.findByIdAndUpdate(
      driver.assignedAmbulance,
      {
        currentLocation: point,
        heading: heading || 0,
        lastLocationAt: now,
      },
      { new: true }
    );
  }

  const payload = {
    driverId: driver._id,
    ambulanceId: ambulance?._id || null,
    lat: Number(lat),
    lng: Number(lng),
    heading: heading || 0,
    updatedAt: now,
  };

  if (driver.owner) {
    emitToRoom(`owner:${driver.owner.toString()}`, 'fleet:location:updated', payload);
  }

  if (bookingId) {
    const booking = await Booking.findOne({ _id: bookingId, driver: driver._id });
    if (booking) {
      const targetCoords = ['Driver Assigned', 'Arriving', 'Arrived'].includes(booking.status)
        ? booking.pickup.location.coordinates
        : booking.destination.location.coordinates;
      const eta = await calculateRouteMetrics([Number(lng), Number(lat)], targetCoords);
      emitToRoom(`booking:${booking._id.toString()}`, 'booking:location:updated', {
        ...payload,
        bookingId: booking._id,
        eta,
      });
    }
  }

  return ApiResponse.success(res, {
    message: 'Location updated.',
    data: payload,
  });
});

const getBookingLiveLocation = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId)
    .populate('ambulance', 'registrationNumber ambulanceType currentLocation heading lastLocationAt')
    .populate('driver', 'currentLocation heading lastLocationAt');

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  await assertBookingParticipant(req.user, booking);

  const coords =
    booking.ambulance?.currentLocation?.coordinates ||
    booking.driver?.currentLocation?.coordinates;

  if (!coords) {
    throw new ApiError(404, 'No live coordinates available for this booking yet.');
  }

  const targetCoords = ['Driver Assigned', 'Arriving', 'Arrived'].includes(booking.status)
    ? booking.pickup.location.coordinates
    : booking.destination.location.coordinates;

  const eta = await calculateRouteMetrics(coords, targetCoords);

  return ApiResponse.success(res, {
    message: 'Live ambulance location and ETA fetched.',
    data: {
      bookingId: booking._id,
      status: booking.status,
      coordinates: { lng: coords[0], lat: coords[1] },
      heading: booking.ambulance?.heading || booking.driver?.heading || 0,
      lastLocationAt: booking.ambulance?.lastLocationAt || booking.driver?.lastLocationAt,
      eta,
    },
  });
});

const getFleetLiveLocations = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);
  const ambulances = await Ambulance.find({ owner: owner._id, isActive: true })
    .select('registrationNumber ambulanceType availabilityStatus isOnline currentLocation heading lastLocationAt assignedDriver')
    .populate({
      path: 'assignedDriver',
      populate: { path: 'user', select: 'name phone' },
    });

  return ApiResponse.success(res, {
    message: 'Fleet live locations fetched.',
    data: ambulances,
  });
});

const calculateDistanceAndEta = asyncHandler(async (req, res) => {
  const { originLat, originLng, destLat, destLng } = req.query;
  if (
    originLat === undefined ||
    originLng === undefined ||
    destLat === undefined ||
    destLng === undefined
  ) {
    throw new ApiError(422, 'originLat, originLng, destLat, and destLng are required.');
  }

  const metrics = await calculateRouteMetrics(
    [Number(originLng), Number(originLat)],
    [Number(destLng), Number(destLat)]
  );

  return ApiResponse.success(res, {
    message: 'Distance and ETA calculated.',
    data: metrics,
  });
});

module.exports = {
  updateDriverLocation,
  getBookingLiveLocation,
  getFleetLiveLocations,
  calculateDistanceAndEta,
};
