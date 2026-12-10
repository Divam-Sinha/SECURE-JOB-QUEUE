const Redis = require('ioredis');
const env = require('./env');

function createRedisClient(clientName = 'default') {
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required for blocking commands (BLMOVE)
    enableReadyCheck: true,
    retryStrategy(times) {
      const delay = Math.min(times * 200, 5000);
      return delay;
    },
  });

  client.on('connect', () => {
    console.log(`[Redis:${clientName}] Connected`);
  });

  client.on('ready', () => {
    console.log(`[Redis:${clientName}] Ready`);
  });

  client.on('error', (err) => {
    console.error(`[Redis:${clientName}] Error:`, err.message);
  });

  client.on('close', () => {
    console.warn(`[Redis:${clientName}] Connection closed`);
  });

  return client;
}

const redis = createRedisClient('api');

async function checkRedisHealth() {
  const start = Date.now();
  const response = await redis.ping();
  return {
    status: response === 'PONG' ? 'up' : 'degraded',
    latencyMs: Date.now() - start,
  };
}

module.exports = {
  redis,
  createRedisClient,
  checkRedisHealth,
};