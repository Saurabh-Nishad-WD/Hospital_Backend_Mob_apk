const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../config/logger');
const { ROLES } = require('../constants/enums');
const { User, DriverProfile, OwnerProfile, Ambulance, Booking } = require('../models');
const { assertBookingParticipant } = require('../utils/access');
const { calculateRouteMetrics } = require('../services/maps.service');
const { setSocketIO } = require('../services/notification.service');

const initSocketIO = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrls.includes('*') ? '*' : env.clientUrls,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Authenticate every WebSocket connection with JWT
  io.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!rawToken) {
        return next(new Error('Authentication error: token required'));
      }

      const decoded = jwt.verify(rawToken, env.jwt.secret);
      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive || user.isSuspended) {
        return next(new Error('Authentication error: invalid or suspended user'));
      }

      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error('Authentication error: invalid token'));
    }
  });

  io.on('connection', async (socket) => {
    const { user } = socket;
    socket.join(`user:${user._id.toString()}`);

    try {
      if (user.role === ROLES.DRIVER) {
        const driver = await DriverProfile.findOne({ user: user._id });
        if (driver) {
          socket.driverProfile = driver;
          socket.join(`driver:${driver._id.toString()}`);
          if (driver.owner) {
            socket.join(`fleet:${driver.owner.toString()}`);
          }
        }
      } else if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(user.role)) {
        const owner = await OwnerProfile.findOne({ user: user._id });
        if (owner) {
          socket.ownerProfile = owner;
          socket.join(`owner:${owner._id.toString()}`);
        }
      } else if (user.role === ROLES.ADMIN) {
        socket.join('admin:monitoring');
      }
    } catch (err) {
      logger.error('Socket room setup error', { error: err.message });
    }

    // Authorize booking room join
    socket.on('booking:join', async ({ bookingId }, ack) => {
      try {
        const booking = await Booking.findById(bookingId);
        if (!booking) {
          if (ack) ack({ success: false, message: 'Booking not found' });
          return;
        }
        await assertBookingParticipant(user, booking);
        socket.join(`booking:${booking._id.toString()}`);
        if (ack) ack({ success: true, room: `booking:${booking._id.toString()}` });
      } catch (err) {
        if (ack) ack({ success: false, message: err.message });
      }
    });

    socket.on('booking:leave', ({ bookingId }) => {
      if (bookingId) {
        socket.leave(`booking:${bookingId}`);
      }
    });

    // Real-time driver location stream
    socket.on('driver:location:update', async (payload, ack) => {
      try {
        if (user.role !== ROLES.DRIVER || !socket.driverProfile) {
          if (ack) ack({ success: false, message: 'Only drivers can emit location updates' });
          return;
        }

        const { lat, lng, heading = 0, bookingId } = payload || {};
        if (typeof lat !== 'number' || typeof lng !== 'number') {
          if (ack) ack({ success: false, message: 'Numeric lat and lng are required' });
          return;
        }

        const now = new Date();
        const point = { type: 'Point', coordinates: [lng, lat] };

        await DriverProfile.findByIdAndUpdate(socket.driverProfile._id, {
          currentLocation: point,
          heading,
          lastLocationAt: now,
        });

        if (socket.driverProfile.assignedAmbulance) {
          await Ambulance.findByIdAndUpdate(socket.driverProfile.assignedAmbulance, {
            currentLocation: point,
            heading,
            lastLocationAt: now,
          });
        }

        const broadcastData = {
          driverId: socket.driverProfile._id,
          ambulanceId: socket.driverProfile.assignedAmbulance || null,
          lat,
          lng,
          heading,
          updatedAt: now,
        };

        if (socket.driverProfile.owner) {
          io.to(`owner:${socket.driverProfile.owner.toString()}`).emit(
            'fleet:location:updated',
            broadcastData
          );
        }

        if (bookingId) {
          const booking = await Booking.findOne({
            _id: bookingId,
            driver: socket.driverProfile._id,
          });
          if (booking) {
            const targetCoords = ['Driver Assigned', 'Arriving', 'Arrived'].includes(booking.status)
              ? booking.pickup.location.coordinates
              : booking.destination.location.coordinates;
            const eta = await calculateRouteMetrics([lng, lat], targetCoords);
            io.to(`booking:${booking._id.toString()}`).emit('booking:location:updated', {
              ...broadcastData,
              bookingId: booking._id,
              eta,
            });
          }
        }

        if (ack) ack({ success: true, data: broadcastData });
      } catch (err) {
        logger.error('Socket driver:location:update failed', { error: err.message });
        if (ack) ack({ success: false, message: err.message });
      }
    });

    socket.on('disconnect', () => {
      logger.debug(`Socket disconnected: ${user._id.toString()}`);
    });
  });

  setSocketIO(io);
  return io;
};

module.exports = { initSocketIO };
