const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  API_KEY: z.string().min(16, 'API_KEY must be at least 16 characters'),
  HMAC_SECRET: z.string().min(32, 'HMAC_SECRET must be at least 32 characters'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(60),
  JOB_TIMEOUT_MS: z.coerce.number().int().min(1000).default(10000),
  MAX_RETRIES: z.coerce.number().int().min(1).max(10).default(5),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(4),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = Object.freeze(parsed.data);