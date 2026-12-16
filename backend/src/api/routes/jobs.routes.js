const express = require('express');
const { apiKeyAuth } = require('../../security/apiKeyAuth');
const { rateLimiter } = require('../../security/rateLimiter');
const { validateJobSubmission } = require('../../security/validator');
const {
  createJob,
  listJobs,
  listDlqJobs,
  replayJob,
} = require('../controllers/jobs.controller');

const router = express.Router();

router.use(apiKeyAuth);

router.get('/', listJobs);
router.post('/', rateLimiter, validateJobSubmission, createJob);
router.get('/dlq', listDlqJobs);
router.post('/dlq/:id/replay', rateLimiter, replayJob);

module.exports = router;