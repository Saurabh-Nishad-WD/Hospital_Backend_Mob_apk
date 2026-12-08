const ROLES = {
  CUSTOMER: 'customer',
  SINGLE_OWNER: 'single_owner',
  FLEET_OWNER: 'fleet_owner',
  DRIVER: 'driver',
  ADMIN: 'admin',
};

const OWNER_TYPES = {
  SINGLE: 'single',
  FLEET: 'fleet',
};

const AMBULANCE_TYPES = ['BLS', 'ALS', 'ICU', 'NICU', 'MORTUARY', 'AIR', 'PATIENT_TRANSPORT'];

const VERIFICATION_STATUSES = ['pending', 'under_review', 'approved', 'rejected'];

const AMBULANCE_AVAILABILITY = ['available', 'busy', 'offline', 'maintenance'];

const DRIVER_DUTY_STATUSES = ['available', 'on_trip', 'offline'];

const BOOKING_STATUSES = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DRIVER_ASSIGNED: 'Driver Assigned',
  ARRIVING: 'Arriving',
  ARRIVED: 'Arrived',
  OTP_VERIFIED: 'OTP Verified',
  TRIP_STARTED: 'Trip Started',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const BOOKING_STATUS_FLOW = {
  [BOOKING_STATUSES.PENDING]: [
    BOOKING_STATUSES.ACCEPTED,
    BOOKING_STATUSES.DRIVER_ASSIGNED,
    BOOKING_STATUSES.CANCELLED,
  ],
  [BOOKING_STATUSES.ACCEPTED]: [
    BOOKING_STATUSES.DRIVER_ASSIGNED,
    BOOKING_STATUSES.CANCELLED,
  ],
  [BOOKING_STATUSES.DRIVER_ASSIGNED]: [
    BOOKING_STATUSES.ARRIVING,
    BOOKING_STATUSES.CANCELLED,
  ],
  [BOOKING_STATUSES.ARRIVING]: [
    BOOKING_STATUSES.ARRIVED,
    BOOKING_STATUSES.CANCELLED,
  ],
  [BOOKING_STATUSES.ARRIVED]: [
    BOOKING_STATUSES.OTP_VERIFIED,
    BOOKING_STATUSES.CANCELLED,
  ],
  [BOOKING_STATUSES.OTP_VERIFIED]: [BOOKING_STATUSES.TRIP_STARTED],
  [BOOKING_STATUSES.TRIP_STARTED]: [BOOKING_STATUSES.COMPLETED],
  [BOOKING_STATUSES.COMPLETED]: [],
  [BOOKING_STATUSES.CANCELLED]: [],
};

const PAYMENT_METHODS = ['cash', 'online'];

const PAYMENT_STATUSES = [
  'pending',
  'created',
  'authorized',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
];

const OTP_PURPOSES = ['auth_login', 'auth_register', 'password_reset', 'trip_pickup'];

const DEFAULT_FARES = {
  BLS: { baseFare: 500, perKmRate: 25, perMinRate: 2 },
  ALS: { baseFare: 1200, perKmRate: 45, perMinRate: 4 },
  ICU: { baseFare: 2500, perKmRate: 70, perMinRate: 6 },
  NICU: { baseFare: 2800, perKmRate: 75, perMinRate: 6 },
  MORTUARY: { baseFare: 1500, perKmRate: 35, perMinRate: 3 },
  AIR: { baseFare: 50000, perKmRate: 450, perMinRate: 50 },
  PATIENT_TRANSPORT: { baseFare: 400, perKmRate: 20, perMinRate: 2 },
};

module.exports = {
  ROLES,
  OWNER_TYPES,
  AMBULANCE_TYPES,
  VERIFICATION_STATUSES,
  AMBULANCE_AVAILABILITY,
  DRIVER_DUTY_STATUSES,
  BOOKING_STATUSES,
  BOOKING_STATUS_FLOW,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  OTP_PURPOSES,
  DEFAULT_FARES,
};
