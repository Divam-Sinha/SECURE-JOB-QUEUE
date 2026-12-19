const crypto = require('crypto');
const { redis } = require('../config/redis');
const { signPayload } = require('../security/hmac');
const { KEYS, jobKey } = require('./keys');
const { calculateBackoffMs, shouldRetry } = require('./retryPolicy');

const WORKER_STALE_MS = 30_000;

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseHeartbeatMs(worker) {
  const raw =
    worker?.lastHeartbeat ??
    worker?.heartbeatAt ??
    worker?.updatedAt ??
    worker?.lastSeen ??
    worker?.timestamp;

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }

  if (typeof raw === 'string' && raw.trim() !== '') {
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) {
      return numeric < 1e12 ? numeric * 1000 : numeric;
    }
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? null : parsed;
  }

  return null;
}

function buildSignedJob({ type, payload, delayMs = 0, maxRetries, timeoutMs }) {
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const runAt = createdAt + delayMs;

  const coreData = {
    id,
    type,
    payload,
    maxRetries,
    timeoutMs,
    createdAt,
  };

  return {
    ...coreData,
    attempts: 0,
    runAt,
    signature: signPayload(coreData),
  };
}

async function enqueueJob(jobInput) {
  const job = buildSignedJob(jobInput);
  const serialized = JSON.stringify(job);
  const isDelayed = job.runAt > Date.now();

  const pipeline = redis.pipeline();

  pipeline.hset(jobKey(job.id), {
    id: job.id,
    type: job.type,
    payload: JSON.stringify(job.payload ?? {}),
    status: isDelayed ? 'delayed' : 'pending',
    attempts: '0',
    maxRetries: String(job.maxRetries),
    timeoutMs: String(job.timeoutMs),
    createdAt: String(job.createdAt),
    runAt: String(job.runAt),
  });
  pipeline.expire(jobKey(job.id), 86400);

  if (isDelayed) {
    pipeline.zadd(KEYS.DELAYED, job.runAt, serialized);
  } else {
    pipeline.lpush(KEYS.PENDING, serialized);
  }

  pipeline.incr(KEYS.METRICS.ENQUEUED);
  await pipeline.exec();

  return job;
}

async function dequeueJob(blockingClient, timeoutSec = 2) {
  const raw = await blockingClient.blmove(
    KEYS.PENDING,
    KEYS.PROCESSING,
    'RIGHT',
    'LEFT',
    timeoutSec
  );
  return raw;
}

async function markCompleted(rawJob, jobId, durationMs) {
  await redis
    .pipeline()
    .lrem(KEYS.PROCESSING, 1, rawJob)
    .hset(jobKey(jobId), {
      status: 'completed',
      completedAt: String(Date.now()),
      durationMs: String(durationMs),
    })
    .incr(KEYS.METRICS.COMPLETED)
    .exec();
}

async function handleJobFailure(rawJob, job, errorMessage) {
  const nextAttempt = (job.attempts || 0) + 1;

  if (shouldRetry(nextAttempt, job.maxRetries)) {
    const backoffMs = calculateBackoffMs(nextAttempt);
    const nextRunAt = Date.now() + backoffMs;
    const retryEnvelope = JSON.stringify({
      ...job,
      attempts: nextAttempt,
      runAt: nextRunAt,
      lastError: errorMessage,
    });

    await redis
      .pipeline()
      .lrem(KEYS.PROCESSING, 1, rawJob)
      .zadd(KEYS.DELAYED, nextRunAt, retryEnvelope)
      .hset(jobKey(job.id), {
        status: 'retrying',
        attempts: String(nextAttempt),
        lastError: errorMessage,
        nextRunAt: String(nextRunAt),
      })
      .incr(KEYS.METRICS.RETRIED)
      .exec();

    return { action: 'retrying', attempt: nextAttempt, backoffMs };
  }

  await moveToDlq(rawJob, job, errorMessage, 'max_retries_exceeded');
  return { action: 'dlq', attempt: nextAttempt };
}

async function moveToDlq(rawJob, job, reason, category = 'failed') {
  const dlqEntry = JSON.stringify({
    ...job,
    failedAt: new Date().toISOString(),
    failureCategory: category,
    failureReason: reason,
  });

  const pipeline = redis
    .pipeline()
    .lrem(KEYS.PROCESSING, 1, rawJob)
    .lpush(KEYS.DLQ, dlqEntry)
    .ltrim(KEYS.DLQ, 0, 499)
    .incr(KEYS.METRICS.FAILED)
    .incr(KEYS.METRICS.DLQ);

  if (job && job.id) {
    pipeline.hset(jobKey(job.id), {
      status: 'dlq',
      failureCategory: category,
      failureReason: reason,
      failedAt: String(Date.now()),
    });
  }

  await pipeline.exec();
}

async function getJobs(limit = 50) {
  const pattern = jobKey('*');
  let cursor = '0';
  const matchedKeys = [];

  do {
    const [nextCursor, batch] = await redis.scan(
      cursor,
      'MATCH',
      pattern,
      'COUNT',
      100
    );
    cursor = nextCursor;
    matchedKeys.push(...batch);
  } while (cursor !== '0');

  if (matchedKeys.length === 0) {
    return [];
  }

  const pipeline = redis.pipeline();
  for (const key of matchedKeys) {
    pipeline.hgetall(key);
  }
  const results = await pipeline.exec();

  return results
    .map(([, data]) => {
      if (!data || !data.id) return null;

      let parsedPayload = {};
      if (data.payload) {
        try {
          parsedPayload = JSON.parse(data.payload);
        } catch {
          parsedPayload = data.payload;
        }
      }

      const rawAttempts = Number(data.attempts || 0);
      const attempts =
        data.status === 'completed' && rawAttempts === 0 ? 1 : rawAttempts;

      return {
        id: data.id,
        type: data.type,
        status: data.status || 'pending',
        payload: parsedPayload,
        attempts,
        maxRetries: Number(data.maxRetries || 2),
        timeoutMs: data.timeoutMs ? Number(data.timeoutMs) : undefined,
        createdAt: data.createdAt ? Number(data.createdAt) : Date.now(),
        runAt: data.runAt ? Number(data.runAt) : undefined,
        completedAt: data.completedAt ? Number(data.completedAt) : undefined,
        durationMs: data.durationMs ? Number(data.durationMs) : undefined,
        failedAt: data.failedAt ? Number(data.failedAt) : undefined,
        failureCategory: data.failureCategory || undefined,
        failureReason: data.failureReason || undefined,
        lastError: data.lastError || undefined,
        replayedFrom: data.replayedFrom || undefined,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

async function getDlqJobs(limit = 50) {
  const entries = await redis.lrange(KEYS.DLQ, 0, limit - 1);
  return entries.map((item) => JSON.parse(item));
}

async function replayDlqJob(jobId) {
  const entries = await redis.lrange(KEYS.DLQ, 0, -1);
  const matchRaw = entries.find((entry) => {
    try {
      return JSON.parse(entry).id === jobId;
    } catch {
      return false;
    }
  });

  if (!matchRaw) {
    return null;
  }

  const parsed = JSON.parse(matchRaw);
  const replayedJob = buildSignedJob({
    type: parsed.type,
    payload: parsed.payload,
    delayMs: 0,
    maxRetries: parsed.maxRetries || 5,
    timeoutMs: parsed.timeoutMs || 10000,
  });

  await redis
    .pipeline()
    .lrem(KEYS.DLQ, 1, matchRaw)
    .lpush(KEYS.PENDING, JSON.stringify(replayedJob))
    .hset(jobKey(replayedJob.id), {
      id: replayedJob.id,
      type: replayedJob.type,
      payload: JSON.stringify(replayedJob.payload ?? {}),
      status: 'pending',
      attempts: '0',
      maxRetries: String(replayedJob.maxRetries),
      timeoutMs: String(replayedJob.timeoutMs),
      replayedFrom: jobId,
      createdAt: String(replayedJob.createdAt),
      runAt: String(replayedJob.runAt),
    })
    .expire(jobKey(replayedJob.id), 86400)
    .incr(KEYS.METRICS.ENQUEUED)
    .exec();

  return replayedJob;
}

async function getQueueMetrics() {
  const pipeline = redis.pipeline();
  pipeline.llen(KEYS.PENDING);
  pipeline.llen(KEYS.PROCESSING);
  pipeline.zcard(KEYS.DELAYED);
  pipeline.llen(KEYS.DLQ);
  pipeline.get(KEYS.METRICS.ENQUEUED);
  pipeline.get(KEYS.METRICS.COMPLETED);
  pipeline.get(KEYS.METRICS.FAILED);
  pipeline.get(KEYS.METRICS.RETRIED);
  pipeline.get(KEYS.METRICS.TAMPERED);
  pipeline.lrange(KEYS.SECURITY_ALERTS, 0, 19);
  pipeline.hgetall(KEYS.WORKERS_HEARTBEAT);

  const results = await pipeline.exec();
  const val = (idx) => results[idx]?.[1];

  const workersRaw = val(10) || {};
  const now = Date.now();
  const workers = [];
  const staleWorkerIds = [];

  for (const [fieldKey, rawEntry] of Object.entries(workersRaw)) {
    const parsed = safeJsonParse(rawEntry);
    if (!parsed || typeof parsed !== 'object') {
      staleWorkerIds.push(fieldKey);
      continue;
    }

    const lastSeenMs = parseHeartbeatMs(parsed);
    if (lastSeenMs !== null && now - lastSeenMs > WORKER_STALE_MS) {
      staleWorkerIds.push(fieldKey);
      continue;
    }

    workers.push(parsed);
  }

  if (staleWorkerIds.length > 0) {
    await redis.hdel(KEYS.WORKERS_HEARTBEAT, ...staleWorkerIds);
  }

  workers.sort((a, b) =>
    String(a.id ?? a.workerId ?? '').localeCompare(
      String(b.id ?? b.workerId ?? '')
    )
  );

  const securityAlerts = (val(9) || []).map(safeJsonParse).filter(Boolean);

  return {
    queues: {
      pending: Number(val(0) || 0),
      processing: Number(val(1) || 0),
      delayed: Number(val(2) || 0),
      dlq: Number(val(3) || 0),
    },
    totals: {
      enqueued: Number(val(4) || 0),
      completed: Number(val(5) || 0),
      failed: Number(val(6) || 0),
      retried: Number(val(7) || 0),
      tampered: Number(val(8) || 0),
    },
    securityAlerts,
    workers,
    timestamp: new Date().toISOString(),
  };
}

module.exports = {
  enqueueJob,
  dequeueJob,
  markCompleted,
  handleJobFailure,
  moveToDlq,
  getJobs,
  getDlqJobs,
  replayDlqJob,
  getQueueMetrics,
};