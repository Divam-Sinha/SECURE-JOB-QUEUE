const {
  enqueueJob,
  getJobs,
  getDlqJobs,
  replayDlqJob,
} = require('../../queue/queueService');

async function createJob(req, res, next) {
  try {
    const job = await enqueueJob(req.validatedJob);
    return res.status(202).json({
      message: 'Job accepted and signed',
      job: {
        id: job.id,
        type: job.type,
        status: job.runAt > Date.now() ? 'delayed' : 'pending',
        runAt: new Date(job.runAt).toISOString(),
        maxRetries: job.maxRetries,
        timeoutMs: job.timeoutMs,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listJobs(req, res, next) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const jobs = await getJobs(limit);
    return res.status(200).json({
      count: jobs.length,
      jobs,
    });
  } catch (err) {
    return next(err);
  }
}

async function listDlqJobs(req, res, next) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const jobs = await getDlqJobs(limit);
    return res.status(200).json({
      count: jobs.length,
      jobs,
    });
  } catch (err) {
    return next(err);
  }
}

async function replayJob(req, res, next) {
  try {
    const { id } = req.params;
    const replayed = await replayDlqJob(id);

    if (!replayed) {
      return res.status(404).json({
        error: 'Not Found',
        message: `No DLQ job found with id ${id}`,
      });
    }

    return res.status(202).json({
      message: 'DLQ job re-signed and re-enqueued',
      replayedFrom: id,
      newJobId: replayed.id,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createJob,
  listJobs,
  listDlqJobs,
  replayJob,
};