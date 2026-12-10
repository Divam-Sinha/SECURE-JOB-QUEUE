const crypto = require('crypto');
const env = require('../config/env');

function canonicalize(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = canonicalize(value[key]);
  }
  return sorted;
}

function signPayload(data) {
  const canonical = JSON.stringify(canonicalize(data));
  return crypto
    .createHmac('sha256', env.HMAC_SECRET)
    .update(canonical, 'utf8')
    .digest('hex');
}

function verifySignature(data, providedSignature) {
  if (typeof providedSignature !== 'string' || !providedSignature) {
    return false;
  }

  const expectedSignature = signPayload(data);
  const expectedBuf = Buffer.from(expectedSignature, 'hex');
  const providedBuf = Buffer.from(providedSignature, 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

module.exports = {
  signPayload,
  verifySignature,
};