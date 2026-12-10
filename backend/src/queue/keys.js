const KEYS = Object.freeze({
  // Core queues
  PENDING: 'jobs:pending',         // List: ready-to-run jobs
  PROCESSING: 'jobs:processing',   // List: in-flight jobs (moved via BLMOVE)
  DELAYED: 'jobs:delayed',         // Sorted Set (score = runAt epoch ms)
  DLQ: 'jobs:dlq',                 // List: permanently failed or tampered jobs

  // Job state & observability
  JOB_PREFIX: 'job:',              // Hash per job: job:<id>
  SECURITY_ALERTS: 'security:alerts',
  WORKERS_HEARTBEAT: 'workers:heartbeat', // Hash: workerId -> JSON status

  // Counters
  METRICS: Object.freeze({
    ENQUEUED: 'metrics:jobs:enqueued',
    COMPLETED: 'metrics:jobs:completed',
    FAILED: 'metrics:jobs:failed',
    RETRIED: 'metrics:jobs:retried',
    DLQ: 'metrics:jobs:dlq',
    TAMPERED: 'metrics:security:tampered_payload',
  }),
});

function jobKey(jobId) {
  return `${KEYS.JOB_PREFIX}${jobId}`;
}

module.exports = {
  KEYS,
  jobKey,
};