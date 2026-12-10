const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 60_000;

function calculateBackoffMs(attempt) {
  const exponential = Math.min(
    BASE_DELAY_MS * Math.pow(2, Math.max(0, attempt - 1)),
    MAX_DELAY_MS
  );
  // Add up to 25% random jitter to desynchronize concurrent retries
  const jitter = Math.floor(Math.random() * (exponential * 0.25));
  return exponential + jitter;
}

function shouldRetry(attempts, maxRetries) {
  return attempts < maxRetries;
}

module.exports = {
  calculateBackoffMs,
  shouldRetry,
};