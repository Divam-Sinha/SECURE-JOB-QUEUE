const crypto = require('crypto');
const env = require('../config/env');
const { redis } = require('../config/redis');
const { recordSecurityEvent } = require('./apiKeyAuth');

// Atomic sliding-window log: prune expired -> count -> add if under limit
const SLIDING_WINDOW_LUA = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local windowMs = tonumber(ARGV[2])
  local maxRequests = tonumber(ARGV[3])
  local member = ARGV[4]

  redis.call('ZREMRANGEBYSCORE', key, 0, now - windowMs)
  local current = redis.call('ZCARD', key)

  if current >= maxRequests then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local resetMs = windowMs
    if oldest[2] then
      resetMs = math.max(0, (tonumber(oldest[2]) + windowMs) - now)
    end
    return { 0, 0, resetMs }
  end

  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, windowMs)

  local remaining = maxRequests - current - 1
  return { 1, remaining, windowMs }
`;

async function rateLimiter(req, res, next) {
  const identifier = req.ip || 'unknown';
  const key = `ratelimit:${identifier}`;
  const now = Date.now();
  const member = `${now}-${crypto.randomUUID()}`;

  try {
    const [allowed, remaining, resetMs] = await redis.eval(
      SLIDING_WINDOW_LUA,
      1,
      key,
      now,
      env.RATE_LIMIT_WINDOW_MS,
      env.RATE_LIMIT_MAX_REQUESTS,
      member
    );

    res.setHeader('X-RateLimit-Limit', env.RATE_LIMIT_MAX_REQUESTS);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil((now + resetMs) / 1000));

    if (!allowed) {
      const retryAfterSec = Math.ceil(resetMs / 1000);
      res.setHeader('Retry-After', retryAfterSec);
      recordSecurityEvent('rate_limit_exceeded', {
        ip: identifier,
        path: req.originalUrl,
      });

      return res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Retry in ${retryAfterSec}s.`,
      });
    }

    return next();
  } catch (err) {
    console.error('[RateLimiter] Redis error (failing open):', err.message);
    return next();
  }
}

module.exports = {
  rateLimiter,
};