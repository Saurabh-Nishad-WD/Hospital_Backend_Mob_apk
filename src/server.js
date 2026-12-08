const http = require('http');
const app = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDB, disconnectDB } = require('./config/db');
const { initSocketIO } = require('./sockets');

const startServer = async () => {
  await connectDB();

  const server = http.createServer(app);
  initSocketIO(server);

  server.listen(env.port, () => {
    logger.info(
      `Doctor Adda backend listening on port ${env.port} (${env.nodeEnv}) at ${env.apiPrefix}`
    );
  });

  const gracefulShutdown = async (signal) => {
    logger.info(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
};

startServer().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
