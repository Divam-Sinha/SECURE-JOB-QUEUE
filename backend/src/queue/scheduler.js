const { KEYS } = require('./keys');

// Atomically pops up to 50 due jobs from ZSET and pushes them to PENDING list
const PROMOTE_DUE_JOBS_LUA = `
  local delayedKey = KEYS[1]
  local pendingKey = KEYS[2]
  local now = tonumber(ARGV[1])
  local batchSize = tonumber(ARGV[2])

  local dueJobs = redis.call('ZRANGEBYSCORE', delayedKey, '-inf', now, 'LIMIT', 0, batchSize)
  if #dueJobs == 0 then
    return 0
  end

  for _, job in ipairs(dueJobs) do
    redis.call('ZREM', delayedKey, job)
    redis.call('LPUSH', pendingKey, job)
  end

  return #dueJobs
`;

function startScheduler(redisClient, intervalMs = 1000) {
  let running = false;

  const timer = setInterval(async () => {
    if (running) return;
    running = true;

    try {
      const promoted = await redisClient.eval(
        PROMOTE_DUE_JOBS_LUA,
        2,
        KEYS.DELAYED,
        KEYS.PENDING,
        Date.now(),
        50
      );

      if (promoted > 0) {
        console.log(`[Scheduler] Promoted ${promoted} delayed job(s) to pending`);
      }
    } catch (err) {
      console.error('[Scheduler] Error promoting delayed jobs:', err.message);
    } finally {
      running = false;
    }
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}

module.exports = {
  startScheduler,
};