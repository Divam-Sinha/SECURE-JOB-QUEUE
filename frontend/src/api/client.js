const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';
const DEFAULT_API_KEY = import.meta.env.VITE_API_KEY || '';

async function request(path, options = {}, apiKeyOverride, onRateLimitUpdate) {
  const apiKey = apiKeyOverride !== undefined ? apiKeyOverride : DEFAULT_API_KEY;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
      ...(options.headers || {}),
    },
  });

  const limit = response.headers.get('X-RateLimit-Limit');
  const remaining = response.headers.get('X-RateLimit-Remaining');
  const reset = response.headers.get('X-RateLimit-Reset');

  if (onRateLimitUpdate && limit !== null && remaining !== null) {
    onRateLimitUpdate({
      limit: Number(limit),
      remaining: Number(remaining),
      resetEpochSec: reset ? Number(reset) : null,
      updatedAt: Date.now(),
    });
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(data.message || data.error || `HTTP ${response.status}`);
    err.status = response.status;
    err.details = data.details;
    throw err;
  }

  return data;
}

export function submitJob(jobPayload, { apiKeyOverride, onRateLimitUpdate } = {}) {
  return request(
    '/api/jobs',
    {
      method: 'POST',
      body: JSON.stringify(jobPayload),
    },
    apiKeyOverride,
    onRateLimitUpdate
  );
}

export function fetchDlqJobs(limit = 50, onRateLimitUpdate) {
  return request(
    `/api/jobs/dlq?limit=${limit}`,
    { method: 'GET' },
    undefined,
    onRateLimitUpdate
  );
}

export function replayDlqJob(jobId, onRateLimitUpdate) {
  return request(
    `/api/jobs/dlq/${encodeURIComponent(jobId)}/replay`,
    { method: 'POST' },
    undefined,
    onRateLimitUpdate
  );
}

// Optional endpoint scaffold: returns [] gracefully until GET /api/jobs is added on backend
export async function fetchAllJobs(limit = 50) {
  try {
    const data = await request(`/api/jobs?limit=${limit}`, { method: 'GET' });
    return Array.isArray(data.jobs) ? data.jobs : [];
  } catch (err) {
    if (err.status === 404 || err.status === 405) {
      return null;
    }
    return null;
  }
}

export function subscribeMetrics({ onData, onStatusChange, onReconnectAttempt }) {
  let source = null;
  let isDisposed = false;
  let attempts = 0;

  function connect() {
    if (isDisposed) return;
    if (source) {
      source.close();
    }

    onStatusChange(attempts > 0 ? 'reconnecting' : 'connecting');
    source = new EventSource(`${API_BASE_URL}/api/metrics/stream`);

    source.onopen = () => {
      if (isDisposed) return;
      attempts = 0;
      if (onReconnectAttempt) onReconnectAttempt(0);
      onStatusChange('connected');
    };

    source.onmessage = (event) => {
      if (isDisposed) return;
      try {
        const parsed = JSON.parse(event.data);
        onData(parsed);
        onStatusChange('connected');
      } catch (err) {
        console.error('[SSE] Failed to parse metrics:', err);
      }
    };

    source.onerror = () => {
      if (isDisposed) return;
      attempts += 1;
      if (onReconnectAttempt) onReconnectAttempt(attempts);
      onStatusChange('reconnecting');
    };
  }

  connect();

  return {
    reconnect: () => {
      attempts += 1;
      if (onReconnectAttempt) onReconnectAttempt(attempts);
      connect();
    },
    close: () => {
      isDisposed = true;
      if (source) source.close();
    },
  };
}