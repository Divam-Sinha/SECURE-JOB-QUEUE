const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('../config/env');
const { checkRedisHealth } = require('../config/redis');

const app = express();

// Trust Render's reverse proxy so req.ip reflects the real client IP instead of ::1
app.set('trust proxy', 1);

// 1. API Hardening
app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-api-key'],
  })
);

// 2. Strict Payload Size Cap (prevents payload-bombing DoS)
app.use(express.json({ limit: '10kb', strict: true }));

// 3. Health & Readiness Endpoint
app.get('/health', async (req, res) => {
  try {
    const redisHealth = await checkRedisHealth();
    res.status(200).json({
      status: 'ok',
      uptimeSec: Math.floor(process.uptime()),
      redis: redisHealth,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      redis: { status: 'down', message: err.message },
      timestamp: new Date().toISOString(),
    });
  }
});

// 4. API Routes
app.use('/api/jobs', require('./routes/jobs.routes'));
app.use('/api/metrics', require('./routes/metrics.routes'));

// 5. 404 Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} does not exist`,
  });
});

// 6. Centralized Error Handler (explicitly catches 413 payload bombs & malformed JSON)
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Payload Too Large',
      message: 'Request body exceeds the 10KB security limit',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'Invalid JSON',
      message: 'Request body contains malformed JSON',
    });
  }

  const statusCode = err.statusCode || 500;
  console.error('[API Error]', err);

  res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal Server Error' : err.name || 'Error',
    message:
      env.NODE_ENV === 'production' && statusCode >= 500
        ? 'An unexpected error occurred'
        : err.message,
  });
});

module.exports = app;