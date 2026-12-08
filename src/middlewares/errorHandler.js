const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const notFoundHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  let error = err;

  if (err.name === 'CastError') {
    error = new ApiError(400, `Invalid ${err.path}: ${err.value}`);
  } else if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {}).join(', ');
    error = new ApiError(409, `Duplicate value for field(s): ${fields}`);
  } else if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    error = new ApiError(422, 'Database validation failed', details);
  } else if (!(err instanceof ApiError)) {
    error = new ApiError(err.statusCode || 500, err.message || 'Internal Server Error', null, false);
  }

  if (error.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${error.message}`, {
      stack: err.stack,
    });
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${error.statusCode} ${error.message}`);
  }

  const responseBody = {
    success: false,
    message: error.message,
  };

  if (error.errors) {
    responseBody.errors = error.errors;
  }
  if (!env.isProd && error.statusCode >= 500) {
    responseBody.stack = err.stack;
  }

  res.status(error.statusCode).json(responseBody);
};

module.exports = { notFoundHandler, errorHandler };
