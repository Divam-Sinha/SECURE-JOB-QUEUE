const { verifySignature } = require('../security/hmac');
const { recordSecurityEvent } = require('../security/apiKeyAuth');
const {
  markCompleted,
  handleJobFailure,
  moveToDlq,
} = require('../queue/queueService');
const { getHandler } = require('./handlers');
const { withTimeout } = require('./timeoutWrapper');

async function processRawJob(rawJob, workerId) {
  let job;
  try {
    job = JSON.parse(rawJob);
  } catch (err) {
    recordSecurityEvent('malformed_job_json', { workerId });
    await moveToDlq(rawJob, { id: 'unknown' }, 'Malformed JSON in queue', 'corrupted');
    return;
  }

  // 1. Verify HMAC-SHA256 signature on the exact signed fields
  const coreData = {
    id: job.id,
    type: job.type,
    payload: job.payload,
    maxRetries: job.maxRetries,
    timeoutMs: job.timeoutMs,
    createdAt: job.createdAt,
  };

  if (!verifySignature(coreData, job.signature)) {
    console.error(`[${workerId}] SECURITY ALERT: Invalid HMAC signature for job ${job.id}`);
    recordSecurityEvent('tampered_payload', {
      jobId: job.id,
      type: job.type,
      workerId,
    });
    await moveToDlq(
      rawJob,
      job,
      'HMAC-SHA256 signature verification failed (possible payload tampering)',
      'security_tamper'
    );
    return;
  }

  // 2. Resolve handler
  const handler = getHandler(job.type);
  if (!handler) {
    await moveToDlq(rawJob, job, `No handler registered for job type "${job.type}"`, 'invalid_type');
    return;
  }

  // 3. Execute with hard timeout
  const start = Date.now();
  try {
    await withTimeout(handler(job.payload), job.timeoutMs);
    const durationMs = Date.now() - start;
    await markCompleted(rawJob, job.id, durationMs);
    console.log(`[${workerId}] Completed job ${job.id} (${job.type}) in ${durationMs}ms`);
  } catch (err) {
    const result = await handleJobFailure(rawJob, job, err.message);
    if (result.action === 'retrying') {
      console.warn(
        `[${workerId}] Job ${job.id} failed (attempt ${result.attempt}/${job.maxRetries}). Retrying in ${result.backoffMs}ms: ${err.message}`
      );
    } else {
      console.error(
        `[${workerId}] Job ${job.id} exhausted retries -> moved to DLQ: ${err.message}`
      );
    }
  }
}

module.exports = {
  processRawJob,
};