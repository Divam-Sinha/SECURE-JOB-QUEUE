import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  KeyRound,
  Lock,
  Send,
  TimerOff,
  XCircle,
  Zap,
} from 'lucide-react';
import { submitJob } from '../api/client';

const MAX_BYTES = 10240;

function canonicalize(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = canonicalize(value[key]);
  }
  return sorted;
}

async function computeSha256Hex(text) {
  if (!window.crypto?.subtle) return 'WebCrypto unavailable';
  const encoded = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function JobSubmitForm({
  activeWorkers = 0,
  onJobDispatched,
  onSecurityTrigger,
  onRateLimitUpdate,
}) {
  const [type, setType] = useState('email');
  const [to, setTo] = useState('user@example.com');
  const [subject, setSubject] = useState('Order Confirmation #4821');
  const [body, setBody] = useState('Your order has been processed and signed.');
  const [url, setUrl] = useState('https://hooks.example.com/events');
  const [method, setMethod] = useState('POST');
  const [webhookDataText, setWebhookDataText] = useState(
    '{\n  "source": "dashboard",\n  "orderId": "ORD-4821"\n}'
  );

  const [delayMs, setDelayMs] = useState(0);
  const [maxRetries, setMaxRetries] = useState(3);
  const [timeoutMs, setTimeoutMs] = useState(5000);

  const [simulateFailure, setSimulateFailure] = useState(false);
  const [simulateSlow, setSimulateSlow] = useState(false);

  const [showSigPreview, setShowSigPreview] = useState(false);
  const [canonicalDigest, setCanonicalDigest] = useState('');
  const [lastDispatchedMeta, setLastDispatchedMeta] = useState(null);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const builtJobResult = useMemo(() => {
    if (type === 'email') {
      const cleanSubject = subject
        .replace(/\[FAIL\]/gi, '')
        .replace(/\[SLOW\]/gi, '')
        .trim();
      const tags = [
        simulateFailure ? '[FAIL]' : '',
        simulateSlow ? '[SLOW]' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const effectiveSubject = tags ? `${tags} ${cleanSubject}` : cleanSubject;

      return {
        valid: true,
        job: {
          type: 'email',
          payload: {
            to,
            subject: effectiveSubject,
            body,
          },
          delayMs: Number(delayMs),
          maxRetries: Number(maxRetries),
          timeoutMs: Number(timeoutMs),
        },
      };
    }

    let parsedData = {};
    try {
      parsedData = webhookDataText.trim() ? JSON.parse(webhookDataText) : {};
      if (typeof parsedData !== 'object' || Array.isArray(parsedData) || parsedData === null) {
        return { valid: false, error: 'Webhook JSON data must be an object' };
      }
    } catch {
      return { valid: false, error: 'Invalid JSON in Webhook Data textarea' };
    }

    return {
      valid: true,
      job: {
        type: 'webhook',
        payload: {
          url,
          method,
          data: {
            ...parsedData,
            ...(simulateFailure ? { fail: true } : {}),
            ...(simulateSlow ? { slow: true } : {}),
          },
        },
        delayMs: Number(delayMs),
        maxRetries: Number(maxRetries),
        timeoutMs: Number(timeoutMs),
      },
    };
  }, [
    type,
    to,
    subject,
    body,
    url,
    method,
    webhookDataText,
    delayMs,
    maxRetries,
    timeoutMs,
    simulateFailure,
    simulateSlow,
  ]);

  const serializedEnvelope = useMemo(() => {
    if (!builtJobResult.valid) return '';
    return JSON.stringify(canonicalize(builtJobResult.job));
  }, [builtJobResult]);

  const byteCount = useMemo(() => {
    const raw = builtJobResult.valid
      ? JSON.stringify(builtJobResult.job)
      : type === 'email'
      ? body
      : webhookDataText;
    return new TextEncoder().encode(raw).length;
  }, [builtJobResult, type, body, webhookDataText]);

  const isOverByteCap = byteCount > MAX_BYTES;

  useEffect(() => {
    let cancelled = false;
    if (!serializedEnvelope) {
      setCanonicalDigest('');
      return;
    }
    computeSha256Hex(serializedEnvelope).then((hex) => {
      if (!cancelled) setCanonicalDigest(hex);
    });
    return () => {
      cancelled = true;
    };
  }, [serializedEnvelope]);

  async function dispatchSingle(jobPayload, apiKeyOverride) {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await submitJob(jobPayload, {
        apiKeyOverride,
        onRateLimitUpdate,
      });

      const created = {
        ...res.job,
        payload: jobPayload.payload,
        createdAt: new Date().toISOString(),
        attempts: 0,
      };

      setLastDispatchedMeta({
        id: res.job.id,
        status: res.job.status,
      });

      setFeedback({
        ok: true,
        text: `Enqueued ${res.job.type} (${res.job.id.slice(0, 8)}…) • ${res.job.status}`,
      });

      if (onJobDispatched) onJobDispatched(created);
    } catch (err) {
      setFeedback({
        ok: false,
        text: `${err.status ? `[HTTP ${err.status}] ` : ''}${err.message}`,
      });
      if (onSecurityTrigger && (err.status === 401 || err.status === 403 || err.status === 429)) {
        onSecurityTrigger();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleBurstTest() {
    setLoading(true);
    setFeedback(null);

    const requests = Array.from({ length: 10 }, (_, idx) =>
      submitJob(
        {
          type: 'email',
          payload: {
            to: `burst-${idx + 1}@example.com`,
            subject: `Rate-Limit Burst Probe #${idx + 1}`,
            body: 'Testing atomic Lua sliding-window rate limiter.',
          },
          delayMs: 0,
          maxRetries: 2,
          timeoutMs: 5000,
        },
        { onRateLimitUpdate }
      )
    );

    const results = await Promise.allSettled(requests);
    let accepted = 0;
    let rateLimited = 0;

    for (const r of results) {
      if (r.status === 'fulfilled') {
        accepted += 1;
        if (onJobDispatched) {
          onJobDispatched({
            ...r.value.job,
            payload: { burst: true },
            createdAt: new Date().toISOString(),
            attempts: 0,
          });
        }
      } else if (r.reason?.status === 429) {
        rateLimited += 1;
      }
    }

    if (rateLimited > 0 && onSecurityTrigger) {
      onSecurityTrigger();
    }

    setFeedback({
      ok: rateLimited === 0,
      text: `Burst x10: ${accepted} accepted, ${rateLimited} blocked (HTTP 429)`,
    });
    setLoading(false);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!builtJobResult.valid) {
      setFeedback({ ok: false, text: builtJobResult.error });
      return;
    }
    if (isOverByteCap) {
      setFeedback({ ok: false, text: 'Payload exceeds 10,240 B limit' });
      return;
    }
    dispatchSingle(builtJobResult.job);
  }

  function runQuickScenario(scenario) {
    if (scenario === 'delayed') {
      dispatchSingle({
        type: 'email',
        payload: {
          to: 'demo@example.com',
          subject: 'Delayed Scheduled Reminder',
          body: 'Delivered after 5-second Redis ZSET delay.',
        },
        delayMs: 5000,
        maxRetries: 3,
        timeoutMs: 5000,
      });
    } else if (scenario === 'fail') {
      dispatchSingle({
        type: 'email',
        payload: {
          to: 'retry@example.com',
          subject: '[FAIL] Simulated SMTP Outage',
          body: 'Tests exponential backoff retries -> DLQ.',
        },
        delayMs: 0,
        maxRetries: 2,
        timeoutMs: 5000,
      });
    } else if (scenario === 'timeout') {
      dispatchSingle({
        type: 'email',
        payload: {
          to: 'slow@example.com',
          subject: '[SLOW] Hung Downstream Server',
          body: 'Tests Promise.race hard execution timeout.',
        },
        delayMs: 0,
        maxRetries: 1,
        timeoutMs: 2000,
      });
    } else if (scenario === 'badKey') {
      dispatchSingle(
        {
          type: 'email',
          payload: {
            to: 'attacker@example.com',
            subject: 'Unauthorized Injection Attempt',
            body: 'Should be rejected with HTTP 403.',
          },
        },
        'invalid-hacker-api-key'
      );
    }
  }

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#131316] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Dispatch Signed Job
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Zod-validated • Lua rate-limited • HMAC-SHA256 signed
          </p>
        </div>
      </div>

      {/* Quick Tests Bar */}
      <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#0D0D0F] p-3.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium uppercase tracking-wider text-zinc-300">
            <Zap className="h-3.5 w-3.5 text-[#FF4D4D]" />
            Quick Tests
          </span>
          <span className="font-mono text-xs text-zinc-400">
            Fires immediately
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => runQuickScenario('delayed')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161B] px-2.5 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/25 hover:bg-[#1E1E24] disabled:opacity-50"
          >
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            +5s Delayed
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => runQuickScenario('fail')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161B] px-2.5 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/25 hover:bg-[#1E1E24] disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Test Retry → DLQ
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => runQuickScenario('timeout')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161B] px-2.5 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/25 hover:bg-[#1E1E24] disabled:opacity-50"
          >
            <TimerOff className="h-3.5 w-3.5 text-orange-400" />
            Test Timeout
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => runQuickScenario('badKey')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF4D4D]/35 bg-[#FF4D4D]/10 px-2.5 py-1.5 font-mono text-xs text-[#FF8585] transition hover:bg-[#FF4D4D]/20 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Test Bad Key
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleBurstTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161B] px-2.5 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/25 hover:bg-[#1E1E24] disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5 text-[#FF4D4D]" />
            Burst x10
          </button>
        </div>
      </div>

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label
              htmlFor="job-type"
              className="block font-mono text-xs font-medium text-zinc-300"
            >
              Job Type
            </label>
            <select
              id="job-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0D0D0F] px-3 py-2 font-mono text-xs text-white focus:border-[#FF4D4D] focus:outline-none"
            >
              <option value="email">email</option>
              <option value="webhook">webhook</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="job-delay"
              className="block font-mono text-xs font-medium text-zinc-300"
            >
              Delay (ms)
            </label>
            <input
              id="job-delay"
              type="number"
              min="0"
              step="500"
              value={delayMs}
              onChange={(e) => setDelayMs(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0D0D0F] px-3 py-2 font-mono text-xs text-white tabular-nums focus:border-[#FF4D4D] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="job-retries"
              className="block font-mono text-xs font-medium text-zinc-300"
            >
              Max Retries
            </label>
            <input
              id="job-retries"
              type="number"
              min="1"
              max="10"
              value={maxRetries}
              onChange={(e) => setMaxRetries(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0D0D0F] px-3 py-2 font-mono text-xs text-white tabular-nums focus:border-[#FF4D4D] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="job-timeout"
              className="block font-mono text-xs font-medium text-zinc-300"
            >
              Timeout (ms)
            </label>
            <input
              id="job-timeout"
              type="number"
              min="1000"
              max="60000"
              step="1000"
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0D0D0F] px-3 py-2 font-mono text-xs text-white tabular-nums focus:border-[#FF4D4D] focus:outline-none"
            />
          </div>
        </div>

        {type === 'email' ? (
          <div className="space-y-3">
            {/* Firescript-inspired unified input + coral CTA bar */}
            <div>
              <label
                htmlFor="email-to"
                className="block font-mono text-xs font-medium text-zinc-300"
              >
                Recipient Endpoint
              </label>
              <div className="mt-1.5 flex flex-col gap-2 rounded-xl border border-white/[0.12] bg-[#0D0D0F] p-1.5 sm:flex-row sm:items-center">
                <input
                  id="email-to"
                  type="email"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="user@example.com"
                  className="w-full flex-1 bg-transparent px-3 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || isOverByteCap || !builtJobResult.valid}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#FF4D4D] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(255,77,77,0.55)] transition hover:bg-[#FF6363] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {loading ? 'Signing…' : 'Enqueue Signed Job'}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="email-subject"
                className="block font-mono text-xs font-medium text-zinc-300"
              >
                Subject
              </label>
              <input
                id="email-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0D0D0F] px-3 py-2 text-sm text-white focus:border-[#FF4D4D] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="email-body"
                  className="font-mono text-xs font-medium text-zinc-300"
                >
                  Payload Body
                </label>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isOverByteCap ? 'font-semibold text-[#FF4D4D]' : 'text-zinc-400'
                  }`}
                >
                  {byteCount.toLocaleString()} B / {MAX_BYTES.toLocaleString()} B
                </span>
              </div>
              <textarea
                id="email-body"
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className={`mt-1.5 w-full resize-y rounded-lg border bg-[#0D0D0F] px-3 py-2 text-sm text-white focus:outline-none ${
                  isOverByteCap
                    ? 'border-[#FF4D4D]'
                    : 'border-white/[0.1] focus:border-[#FF4D4D]'
                }`}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="webhook-url"
                className="block font-mono text-xs font-medium text-zinc-300"
              >
                Webhook Endpoint
              </label>
              <div className="mt-1.5 flex flex-col gap-2 rounded-xl border border-white/[0.12] bg-[#0D0D0F] p-1.5 sm:flex-row sm:items-center">
                <select
                  aria-label="HTTP Method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="rounded-lg border border-white/[0.08] bg-[#16161B] px-2.5 py-1.5 font-mono text-xs text-zinc-200 focus:outline-none"
                >
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                </select>
                <input
                  id="webhook-url"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full flex-1 bg-transparent px-2 py-1.5 font-mono text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || isOverByteCap || !builtJobResult.valid}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#FF4D4D] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(255,77,77,0.55)] transition hover:bg-[#FF6363] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {loading ? 'Signing…' : 'Enqueue Signed Job'}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="webhook-data"
                  className="font-mono text-xs font-medium text-zinc-300"
                >
                  Payload JSON Data
                </label>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isOverByteCap ? 'font-semibold text-[#FF4D4D]' : 'text-zinc-400'
                  }`}
                >
                  {byteCount.toLocaleString()} B / {MAX_BYTES.toLocaleString()} B
                </span>
              </div>
              <textarea
                id="webhook-data"
                rows={3}
                value={webhookDataText}
                onChange={(e) => setWebhookDataText(e.target.value)}
                className={`mt-1.5 w-full resize-y rounded-lg border bg-[#0D0D0F] px-3 py-2 font-mono text-xs text-white focus:outline-none ${
                  isOverByteCap || !builtJobResult.valid
                    ? 'border-[#FF4D4D]'
                    : 'border-white/[0.1] focus:border-[#FF4D4D]'
                }`}
              />
            </div>
          </div>
        )}

        {/* Simulation Toggle Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-zinc-400">Simulation:</span>
            <button
              type="button"
              aria-pressed={simulateFailure}
              onClick={() => setSimulateFailure((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-medium transition ${
                simulateFailure
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                  : 'border-white/[0.1] bg-[#0D0D0F] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Simulate Failure
            </button>

            <button
              type="button"
              aria-pressed={simulateSlow}
              onClick={() => setSimulateSlow((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-medium transition ${
                simulateSlow
                  ? 'border-orange-400/70 bg-orange-500/15 text-orange-200'
                  : 'border-white/[0.1] bg-[#0D0D0F] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
              }`}
            >
              <TimerOff className="h-3.5 w-3.5" />
              Simulate Slow
            </button>
          </div>

          {activeWorkers === 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              No workers running — job will queue in Pending.
            </span>
          )}
        </div>

        {/* Collapsible HMAC-SHA256 Signature Preview */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0D0D0F]">
          <button
            type="button"
            onClick={() => setShowSigPreview((prev) => !prev)}
            aria-expanded={showSigPreview}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-left font-mono text-xs text-zinc-300 hover:text-white"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#FF4D4D]" />
              HMAC-SHA256 Envelope &amp; Signature Preview
            </span>
            {showSigPreview ? (
              <ChevronUp className="h-4 w-4 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            )}
          </button>

          {showSigPreview && (
            <div className="space-y-2 border-t border-white/[0.08] px-3.5 py-3 font-mono text-xs">
              <div>
                <span className="text-zinc-400">Canonical SHA-256 Digest:</span>
                <p className="mt-0.5 break-all rounded bg-[#16161B] px-2 py-1 text-zinc-200">
                  {canonicalDigest || '—'}
                </p>
              </div>

              {lastDispatchedMeta && (
                <div>
                  <span className="text-zinc-400">
                    Last Server-Signed Job ({lastDispatchedMeta.id.slice(0, 8)}…):
                  </span>
                  <p className="mt-0.5 break-all rounded bg-[#16161B] px-2 py-1 text-emerald-300">
                    Signed with server HMAC_SECRET • status: {lastDispatchedMeta.status}
                  </p>
                </div>
              )}

              <div>
                <span className="text-zinc-400">Canonical Payload Preview:</span>
                <pre className="mt-0.5 max-h-28 overflow-auto rounded bg-[#16161B] p-2 text-zinc-300">
                  {builtJobResult.valid
                    ? JSON.stringify(canonicalize(builtJobResult.job), null, 2)
                    : builtJobResult.error}
                </pre>
              </div>
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-mono text-xs ${
              feedback.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'border-[#FF4D4D]/45 bg-[#FF4D4D]/12 text-[#FF8585]'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </form>
    </section>
  );
}