const ApiError = require('../utils/ApiError');
const { ROLES } = require('../constants/enums');
const { OwnerProfile, DriverProfile } = require('../models');

/**
 * Ensures the caller is authorized to access or track a booking.
 * Returns { ownerProfile, driverProfile } context for further checks.
 */
const assertBookingParticipant = async (user, booking) => {
  if (user.role === ROLES.ADMIN) {
    return { isAdmin: true };
  }

  if (
    user.role === ROLES.CUSTOMER &&
    booking.customer &&
    booking.customer.toString() === user._id.toString()
  ) {
    return { isCustomer: true };
  }

  if (user.role === ROLES.DRIVER) {
    const driverProfile = await DriverProfile.findOne({ user: user._id });
    if (
      driverProfile &&
      booking.driver &&
      booking.driver.toString() === driverProfile._id.toString()
    ) {
      return { isDriver: true, driverProfile };
    }
  }

  if ([ROLES.SINGLE_OWNER, ROLES.FLEET_OWNER].includes(user.role)) {
    const ownerProfile = await OwnerProfile.findOne({ user: user._id });
    if (
      ownerProfile &&
      booking.owner &&
      booking.owner.toString() === ownerProfile._id.toString()
    ) {
      return { isOwner: true, ownerProfile };
    }
  }

  throw new ApiError(403, 'You are not authorized to access this booking.');
};

const getOwnerProfileForUser = async (userId) => {
  const owner = await OwnerProfile.findOne({ user: userId });
  if (!owner) {
    throw new ApiError(404, 'Owner profile not found.');
  }
  return owner;
};

const getDriverProfileForUser = async (userId) => {
  const driver = await DriverProfile.findOne({ user: userId });
  if (!driver) {
    throw new ApiError(404, 'Driver profile not found.');
  }
  return driver;
};

module.exports = {
  assertBookingParticipant,
  getOwnerProfileForUser,
  getDriverProfileForUser,
};
