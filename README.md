# Doctor Adda – Ambulance Booking & Fleet Management Backend

Production-ready MERN backend (MongoDB, Express.js, Node.js, Socket.IO) powering the **Customer App**, **Single Ambulance Owner App**, **Fleet/Hospital Owner App**, **Driver App**, and **Admin Panel**.

---

## 1. Architecture & Tech Stack

- **Runtime & Framework**: Node.js + Express.js
- **Database**: MongoDB + Mongoose ODM (with `2dsphere` geospatial indexes & TTL OTP indexes)
- **Authentication & Security**: JWT (Access + Refresh Tokens), Bcrypt password & OTP hashing, Role-Based Access Control (RBAC), Helmet, CORS, HPP, `express-mongo-sanitize`, Rate Limiting
- **Real-Time Engine**: Socket.IO (JWT-authenticated WebSockets for live driver tracking, booking rooms, fleet monitoring, and instant notifications)
- **Payments**: Razorpay Orders, HMAC payment signature verification, Webhook handler, Cash confirmation, Refunds & Platform Commission tracking
- **Maps & Routing**: Google Maps Distance Matrix API with automatic Haversine road-factor fallback
- **File & Document Storage**: Cloudinary with automatic local protected `/uploads` fallback

---

## 2. Quick Setup

### Prerequisites
- Node.js >= 18
- MongoDB (Local `mongod` or MongoDB Atlas URI)

### Installation
```bash
npm install
cp .env.example .env
```

Update `.env` with your `MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and optional third-party keys (`RAZORPAY_*`, `GOOGLE_MAPS_API_KEY`, `CLOUDINARY_*`).

### Seed Initial Admin & Platform Settings
```bash
npm run seed
```
Default Admin credentials (configurable in `.env`):
- **Email**: `admin@doctoradda.com`
- **Phone**: `+919999999999`
- **Password**: `Admin@123456`

### Run Server
```bash
# Development
npm run dev

# Production
npm start
```

### Run Automated Integration Tests
Tests run against a real in-memory MongoDB engine (`mongodb-memory-server`) and verify the full end-to-end flow:
```bash
npm test
```

---

## 3. MongoDB Database Structure

| Collection | Purpose |
|---|---|
| `users` | Unified authentication identity across all 5 roles (`customer`, `single_owner`, `fleet_owner`, `driver`, `admin`) |
| `customerprofiles` | Customer emergency contacts, blood group, medical notes, saved addresses |
| `ownerprofiles` | Single & Fleet owner business info, bank/UPI details, KYC documents, verification status, earnings & wallet |
| `hospitals` | Hospital details, specialties, emergency beds, `2dsphere` coordinates, verification status |
| `ambulances` | Vehicle RC/insurance/permit documents, type (`BLS`, `ALS`, `ICU`, `NICU`, `MORTUARY`, `AIR`, `PATIENT_TRANSPORT`), pricing, availability, live `2dsphere` location |
| `driverprofiles` | Driver license, Aadhaar/police verification, assigned ambulance, duty status, live `2dsphere` location, ratings, trips |
| `bookings` | Full lifecycle (`Pending` -> `Accepted` -> `Driver Assigned` -> `Arriving` -> `Arrived` -> `OTP Verified` -> `Trip Started` -> `Completed` / `Cancelled`), fare breakdown, pickup/destination coordinates |
| `otprecords` | Hashed OTPs with TTL auto-expiry and retry limits for login & trip pickup verification |
| `payments` | Razorpay orders/payments, cash records, commission splits, refunds |
| `notifications` | In-app notification inbox + Socket.IO real-time push |
| `platformsettings` | Global commission percentage, default fares per ambulance type, tax %, search radius |
| `auditlogs` | Immutable trail of admin verification, suspension, and settings updates |

---

## 4. API Modules (`/api/v1`)

1. **Auth** (`/auth`): `/register`, `/login`, `/login-otp`, `/refresh-token`, `/me`, `/change-password`, `/logout`
2. **Customer** (`/customers`): `/profile`, `/emergency-contacts`, `/saved-addresses`, `/bookings`
3. **Owner** (`/owners`): `/profile`, `/bank-details`, `/documents`
4. **Driver** (`/drivers`): `/profile`, `/documents`, `/status`, `/trips`, `/earnings`
5. **Ambulances** (`/ambulances`): `/nearby`, `/`, `/my`, `/:id`, `/:id/documents`, `/:id/availability`
6. **Fleet** (`/fleet`): `/overview`, `/drivers`, `/assign-driver`, `/unassign-driver/:ambulanceId`
7. **Hospitals** (`/hospitals`): `/`, `/my`, `/:id`, `/:id/ambulances`
8. **Bookings** (`/bookings`): `/estimate`, `/`, `/:id`, `/:id/accept`, `/:id/reject`, `/:id/assign-driver`, `/:id/status`, `/:id/cancel`, `/:id/rate`
9. **Locations** (`/locations`): `/driver`, `/booking/:bookingId`, `/fleet`, `/distance-eta`
10. **OTP** (`/otp`): `/send`, `/verify`, `/booking/:bookingId/send-pickup`, `/booking/verify-pickup`
11. **Payments** (`/payments`): `/initiate`, `/verify-razorpay`, `/confirm-cash/:bookingId`, `/webhook/razorpay`, `/:paymentId/refund`, `/history`
12. **Dashboards** (`/dashboards`): `/owner`, `/fleet`
13. **Admin** (`/admin`): `/customers`, `/owners`, `/owners/:id/verify`, `/ambulances`, `/ambulances/:id/verify`, `/drivers`, `/drivers/:id/verify`, `/hospitals`, `/hospitals/:id/verify`, `/bookings`, `/payments`, `/users/:userId/suspend`, `/settings`, `/reports`
14. **Notifications** (`/notifications`): `/`, `/read-all`, `/:id/read`, `/device-token`

Import `postman/Doctor-Adda-Backend.postman_collection.json` into Postman for ready-to-run requests.

---

## 5. React Native & Socket.IO Integration Guide

### REST Client Setup (React Native)
Point your React Native API base URL to:
- Android Emulator: `http://10.0.2.2:5000/api/v1`
- iOS Simulator: `http://localhost:5000/api/v1`
- Production: `https://your-domain.com/api/v1`

Include `Authorization: Bearer <accessToken>` on all protected requests.

### Socket.IO Client Setup
```js
import { io } from 'socket.io-client';

const socket = io('https://your-domain.com', {
  auth: { token: accessToken },
  transports: ['websocket'],
});

// Customer / Owner joins an active booking room
socket.emit('booking:join', { bookingId }, (ack) => console.log(ack));

// Driver emits live GPS coordinates every 3-5 seconds
socket.emit('driver:location:update', {
  lat: 28.6139,
  lng: 77.209,
  heading: 90,
  bookingId,
});

// Customer listens for ambulance movement & status updates
socket.on('booking:location:updated', (data) => {
  // { lat, lng, heading, eta: { distanceKm, durationMin } }
});

socket.on('booking:status:updated', (data) => {
  // { bookingId, status }
});
```

---

## 6. Production Deployment (Render / AWS / Docker)

- **Render**: Connect repository; `render.yaml` is pre-configured with `/health` check and environment variable declarations.
- **Docker / AWS ECS / EC2**:
  ```bash
  docker build -t doctor-adda-backend .
  docker run -p 5000:5000 --env-file .env doctor-adda-backend
  ```
- Set `OTP_EXPOSE_IN_RESPONSE=false` in production once your SMS gateway is wired into `src/services/otp.service.js`.
