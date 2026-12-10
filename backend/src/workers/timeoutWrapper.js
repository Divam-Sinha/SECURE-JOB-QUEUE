class JobTimeoutError extends Error {
  constructor(timeoutMs) {
    super(`Job execution exceeded timeout of ${timeoutMs}ms`);
    this.name = 'JobTimeoutError';
  }
}

function withTimeout(promise, timeoutMs) {
  let timer;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new JobTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

module.exports = {
  withTimeout,
  JobTimeoutError,
};