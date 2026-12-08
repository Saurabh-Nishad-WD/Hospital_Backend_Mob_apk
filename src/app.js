const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const hpp = require('hpp');
const mongoSanitize = require('express-mongo-sanitize');
const morgan = require('morgan');

const env = require('./config/env');
const logger = require('./config/logger');
const routes = require('./routes');
const { authenticate } = require('./middlewares/auth');
const { globalLimiter } = require('./middlewares/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const app = express();

app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// CORS configuration for React Native & Admin Panel clients
app.use(
  cors({
    origin: env.clientUrls.includes('*') ? true : env.clientUrls,
    credentials: true,
  })
);

// Rate limiting
app.use(globalLimiter);

// Body parsers (capturing rawBody for Razorpay webhook HMAC verification)
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Prevent NoSQL injection & HTTP parameter pollution
app.use(mongoSanitize());
app.use(hpp());
app.use(compression());

if (!env.isTest) {
  app.use(
    morgan('combined', {
      stream: { write: (msg) => logger.info(msg.trim()) },
    })
  );
}

// Health check endpoint
app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'Doctor Adda Ambulance Backend',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// Protected document access for local upload fallback
app.use(
  '/uploads',
  authenticate,
  express.static(path.resolve(process.cwd(), 'uploads'))
);

// Mount modular REST APIs
app.use(env.apiPrefix, routes);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
