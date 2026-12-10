const express = require('express');
const { apiKeyAuth } = require('../../security/apiKeyAuth');
const { rateLimiter } = require('../../security/rateLimiter');
const { validateJobSubmission } = require('../../security/validator');
const {
  createJob,
  listDlqJobs,
  replayJob,
} = require('../controllers/jobs.controller');

const router = express.Router();

router.use(apiKeyAuth);
router.use(rateLimiter);

router.post('/', validateJobSubmission, createJob);
router.get('/dlq', listDlqJobs);
router.post('/dlq/:id/replay', replayJob);

module.exports = router;