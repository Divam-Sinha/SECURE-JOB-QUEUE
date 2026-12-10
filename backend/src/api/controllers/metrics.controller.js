const { getQueueMetrics } = require('../../queue/queueService');

async function getMetrics(req, res, next) {
  try {
    const metrics = await getQueueMetrics();
    return res.status(200).json(metrics);
  } catch (err) {
    return next(err);
  }
}

async function streamMetrics(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  let isClosed = false;

  const pushSnapshot = async () => {
    if (isClosed) return;
    try {
      const metrics = await getQueueMetrics();
      res.write(`data: ${JSON.stringify(metrics)}\n\n`);
    } catch (err) {
      res.write(
        `event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`
      );
    }
  };

  // Send immediate snapshot on connect, then stream every 2s
  await pushSnapshot();
  const interval = setInterval(pushSnapshot, 2000);

  req.on('close', () => {
    isClosed = true;
    clearInterval(interval);
    res.end();
  });
}

module.exports = {
  getMetrics,
  streamMetrics,
};