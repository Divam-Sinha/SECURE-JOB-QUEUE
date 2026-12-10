const express = require('express');
const {
  getMetrics,
  streamMetrics,
} = require('../controllers/metrics.controller');

const router = express.Router();

router.get('/', getMetrics);
router.get('/stream', streamMetrics);

module.exports = router;