const crypto = require('crypto');
const env = require('../config/env');
const { redis } = require('../config/redis');

function safeCompare(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function recordSecurityEvent(type, details) {
  const event = JSON.stringify({
    type,
    ...details,
    timestamp: new Date().toISOString(),
  });

  redis
    .pipeline()
    .lpush('security:alerts', event)
    .ltrim('security:alerts', 0, 99)
    .incr(`metrics:security:${type}`)
    .exec()
    .catch((err) => console.error('[SecurityAlert] Log failed:', err.message));
}

function apiKeyAuth(req, res, next) {
  const providedKey = req.header('x-api-key');

  if (!providedKey) {
    recordSecurityEvent('missing_api_key', { ip: req.ip, path: req.originalUrl });
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing x-api-key header',
    });
  }

  if (!safeCompare(providedKey, env.API_KEY)) {
    recordSecurityEvent('invalid_api_key', { ip: req.ip, path: req.originalUrl });
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Invalid API key',
    });
  }

  return next();
}

module.exports = {
  apiKeyAuth,
  recordSecurityEvent,
};