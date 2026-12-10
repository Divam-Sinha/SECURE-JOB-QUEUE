const os = require('os');
const env = require('../config/env');
const { redis, createRedisClient } = require('../config/redis');
const { KEYS } = require('../queue/keys');
const { dequeueJob } = require('../queue/queueService');
const { startScheduler } = require('../queue/scheduler');
const { processRawJob } = require('./processor');

const workerClients = [];
let isShuttingDown = false;
let stopScheduler = null;
let heartbeatTimer = null;

async function publishHeartbeats(workerStates) {
  const pipeline = redis.pipeline();
  for (const [workerId, state] of workerStates.entries()) {
    pipeline.hset(
      KEYS.WORKERS_HEARTBEAT,
      workerId,
      JSON.stringify({
        workerId,
        host: os.hostname(),
        pid: process.pid,
        status: state.status,
        currentJobId: state.currentJobId,
        processedCount: state.processedCount,
        lastSeen: new Date().toISOString(),
      })
    );
  }
  await pipeline.exec().catch((err) => {
    console.error('[WorkerPool] Heartbeat error:', err.message);
  });
}

async function runWorkerLoop(workerId, blockingClient, workerStates) {
  console.log(`[${workerId}] Started and listening for jobs...`);

  while (!isShuttingDown) {
    try {
      const state = workerStates.get(workerId);
      state.status = 'idle';
      state.currentJobId = null;

      const rawJob = await dequeueJob(blockingClient, 2);
      if (!rawJob) continue;

      state.status = 'busy';
      try {
        state.currentJobId = JSON.parse(rawJob).id || 'unknown';
      } catch {
        state.currentJobId = 'corrupted';
      }

      await processRawJob(rawJob, workerId);
      state.processedCount += 1;
    } catch (err) {
      if (!isShuttingDown) {
        console.error(`[${workerId}] Loop error:`, err.message);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  console.log(`[${workerId}] Stopped cleanly.`);
}

async function startWorkerPool() {
  console.log(
    `[WorkerPool] Starting ${env.WORKER_CONCURRENCY} concurrent worker(s)...`
  );

  // Start atomic delayed-job scheduler
  stopScheduler = startScheduler(redis, 1000);

  const workerStates = new Map();
  const loops = [];

  for (let i = 1; i <= env.WORKER_CONCURRENCY; i++) {
    const workerId = `worker-${process.pid}-${i}`;
    const client = createRedisClient(workerId);
    workerClients.push(client);

    workerStates.set(workerId, {
      status: 'idle',
      currentJobId: null,
      processedCount: 0,
    });

    loops.push(runWorkerLoop(workerId, client, workerStates));
  }

  // Publish heartbeats every 3 seconds
  await publishHeartbeats(workerStates);
  heartbeatTimer = setInterval(() => publishHeartbeats(workerStates), 3000);
  heartbeatTimer.unref();

  async function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n[WorkerPool] Received ${signal}. Draining active jobs...`);

    if (stopScheduler) stopScheduler();
    if (heartbeatTimer) clearInterval(heartbeatTimer);

    await Promise.allSettled(loops);

    // Clean up worker heartbeats and Redis connections
    const cleanup = redis.pipeline();
    for (const workerId of workerStates.keys()) {
      cleanup.hdel(KEYS.WORKERS_HEARTBEAT, workerId);
    }
    await cleanup.exec().catch(() => {});

    await Promise.allSettled(workerClients.map((c) => c.quit()));
    await redis.quit().catch(() => {});

    console.log('[WorkerPool] Shutdown complete.');
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startWorkerPool();