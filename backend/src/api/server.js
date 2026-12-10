const app = require('./app');
const env = require('../config/env');
const { redis } = require('../config/redis');

const server = app.listen(env.PORT, () => {
  console.log(
    `[Producer API] Running on http://localhost:${env.PORT} (${env.NODE_ENV})`
  );
});

async function shutdown(signal) {
  console.log(`\n[Producer API] Received ${signal}. Shutting down gracefully...`);

  server.close(async () => {
    try {
      await redis.quit();
      console.log('[Producer API] Redis connection closed cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('[Producer API] Error closing Redis:', err.message);
      process.exit(1);
    }
  });

  // Force exit if connections hang beyond 10 seconds
  setTimeout(() => {
    console.error('[Producer API] Forced shutdown after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[Producer API] Unhandled Rejection:', reason);
});