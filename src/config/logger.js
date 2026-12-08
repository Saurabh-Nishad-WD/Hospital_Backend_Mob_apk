const winston = require('winston');
const path = require('path');
const fs = require('fs');
const env = require('./env');

const logsDir = path.resolve(process.cwd(), 'logs');
if (!env.isTest && !fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} [${level.toUpperCase()}]: ${stack || message}${metaStr}`;
  })
);

const transports = [
  new winston.transports.Console({
    silent: env.isTest,
    format: winston.format.combine(winston.format.colorize(), logFormat),
  }),
];

if (!env.isTest) {
  transports.push(
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      format: logFormat,
    }),
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      format: logFormat,
    })
  );
}

const logger = winston.createLogger({
  level: env.isProd ? 'info' : 'debug',
  transports,
});

module.exports = logger;
