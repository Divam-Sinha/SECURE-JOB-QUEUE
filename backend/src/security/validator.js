const { z } = require('zod');
const env = require('../config/env');

const emailPayloadSchema = z
  .object({
    to: z.string().email('Invalid recipient email'),
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(5000),
  })
  .strict();

const webhookPayloadSchema = z
  .object({
    url: z
      .string()
      .url('Invalid webhook URL')
      .refine(
        (u) => u.startsWith('https://') || u.startsWith('http://'),
        'Webhook URL must use http or https'
      ),
    method: z.enum(['POST', 'PUT']).default('POST'),
    data: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

const baseJobOptions = {
  delayMs: z.number().int().min(0).max(86_400_000).default(0),
  maxRetries: z.number().int().min(1).max(10).default(env.MAX_RETRIES),
  timeoutMs: z.number().int().min(1000).max(60_000).default(env.JOB_TIMEOUT_MS),
};

const createJobSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('email'),
      payload: emailPayloadSchema,
      ...baseJobOptions,
    })
    .strict(),
  z
    .object({
      type: z.literal('webhook'),
      payload: webhookPayloadSchema,
      ...baseJobOptions,
    })
    .strict(),
]);

function validateJobSubmission(req, res, next) {
  const parsed = createJobSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Validation Error',
      details: parsed.error.flatten().fieldErrors,
    });
  }

  req.validatedJob = parsed.data;
  return next();
}

module.exports = {
  createJobSchema,
  validateJobSubmission,
};