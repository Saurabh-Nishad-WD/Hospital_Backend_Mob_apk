const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnerProfileForUser } = require('../utils/access');
const { BOOKING_STATUSES } = require('../constants/enums');
const { Ambulance, Booking, DriverProfile, Payment } = require('../models');

const getOwnerDashboard = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);

  const [ambulances, bookingCounts, revenueAgg, recentBookings] = await Promise.all([
    Ambulance.find({ owner: owner._id, isActive: true }).select('availabilityStatus isOnline'),
    Booking.aggregate([
      { $match: { owner: owner._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { owner: owner._id, status: 'paid' } },
      {
        $group: {
          _id: null,
          grossRevenue: { $sum: '$amount' },
          ownerEarnings: { $sum: '$ownerEarningAmount' },
          platformCommission: { $sum: '$platformCommissionAmount' },
        },
      },
    ]),
    Booking.find({ owner: owner._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('customer', 'name phone')
      .populate('ambulance', 'registrationNumber ambulanceType'),
  ]);

  const statusMap = bookingCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalBookings = bookingCounts.reduce((sum, row) => sum + row.count, 0);
  const completedBookings = statusMap[BOOKING_STATUSES.COMPLETED] || 0;
  const cancelledBookings = statusMap[BOOKING_STATUSES.CANCELLED] || 0;

  return ApiResponse.success(res, {
    message: 'Owner dashboard metrics fetched.',
    data: {
      ambulances: {
        total: ambulances.length,
        available: ambulances.filter((a) => a.availabilityStatus === 'available').length,
        offline: ambulances.filter((a) => a.availabilityStatus === 'offline').length,
        onRide: ambulances.filter((a) => a.availabilityStatus === 'busy').length,
        maintenance: ambulances.filter((a) => a.availabilityStatus === 'maintenance').length,
      },
      bookings: {
        total: totalBookings,
        completed: completedBookings,
        cancelled: cancelledBookings,
        active: totalBookings - completedBookings - cancelledBookings,
        byStatus: statusMap,
      },
      revenue: {
        grossRevenue: revenueAgg[0]?.grossRevenue || 0,
        totalRevenue: revenueAgg[0]?.ownerEarnings || owner.totalEarnings || 0,
        platformCommission: revenueAgg[0]?.platformCommission || 0,
        walletBalance: owner.walletBalance || 0,
      },
      recentBookings,
    },
  });
});

const getFleetDashboard = asyncHandler(async (req, res) => {
  const owner = await getOwnerProfileForUser(req.user._id);

  const [ambulances, drivers, revenueByDay] = await Promise.all([
    Ambulance.find({ owner: owner._id, isActive: true })
      .populate({
        path: 'assignedDriver',
        populate: { path: 'user', select: 'name phone' },
      })
      .populate('hospital', 'name'),
    DriverProfile.find({ owner: owner._id })
      .populate('user', 'name phone')
      .populate('assignedAmbulance', 'registrationNumber ambulanceType'),
    Payment.aggregate([
      { $match: { owner: owner._id, status: 'paid' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } },
          grossRevenue: { $sum: '$amount' },
          ownerEarnings: { $sum: '$ownerEarningAmount' },
          transactions: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]),
  ]);

  const vehicleStatus = ambulances.map((a) => ({
    id: a._id,
    registrationNumber: a.registrationNumber,
    ambulanceType: a.ambulanceType,
    availabilityStatus: a.availabilityStatus,
    isOnline: a.isOnline,
    verificationStatus: a.verificationStatus,
    hospital: a.hospital?.name || null,
    assignedDriver: a.assignedDriver?.user?.name || null,
    currentLocation: a.currentLocation,
  }));

  const driverPerformance = drivers.map((d) => ({
    id: d._id,
    name: d.user?.name || 'Driver',
    phone: d.user?.phone || '',
    dutyStatus: d.dutyStatus,
    isOnline: d.isOnline,
    totalTrips: d.totalTrips,
    ratingAvg: d.ratingAvg,
    totalEarnings: d.totalEarnings,
    assignedVehicle: d.assignedAmbulance?.registrationNumber || null,
  }));

  return ApiResponse.success(res, {
    message: 'Fleet dashboard metrics fetched.',
    data: {
      summary: {
        totalDrivers: drivers.length,
        onlineDrivers: drivers.filter((d) => d.isOnline).length,
        totalVehicles: ambulances.length,
        activeVehicles: ambulances.filter(
          (a) => a.isOnline && a.verificationStatus === 'approved'
        ).length,
        onRideVehicles: ambulances.filter((a) => a.availabilityStatus === 'busy').length,
      },
      vehicleStatus,
      driverPerformance,
      revenueReports: revenueByDay,
    },
  });
});

module.exports = {
  getOwnerDashboard,
  getFleetDashboard,
};
