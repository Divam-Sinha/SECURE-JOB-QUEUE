import { useState } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { submitJob } from '../api/client';

const ALERT_BADGE = {
  tampered_payload: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  rate_limit_exceeded: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  invalid_api_key: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  missing_api_key: 'bg-slate-700/50 text-slate-200 border-slate-600',
};

export default function SecurityAlertsFeed({ alerts = [], onTestTriggered }) {
  const [testing, setTesting] = useState(false);

  async function handleInlineBadKeyTest() {
    setTesting(true);
    try {
      await submitJob(
        {
          type: 'email',
          payload: {
            to: 'attacker@example.com',
            subject: 'Unauthorized Injection Attempt',
            body: 'Triggered from Security Alerts empty state.',
          },
        },
        { apiKeyOverride: 'invalid-hacker-api-key' }
      );
    } catch {
      // Expected HTTP 403 rejection
    } finally {
      setTesting(false);
      if (onTestTriggered) onTestTriggered();
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/65 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Security Alerts
          </h2>
          <p className="text-xs text-slate-400">
            Auth rejections, rate-limit blocks, and HMAC tamper detections
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 py-1 font-mono text-xs font-medium text-rose-300 tabular-nums">
          <ShieldAlert className="h-3.5 w-3.5" />
          {alerts.length} recent
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700/80 p-6 text-center text-xs text-slate-300">
          <p>No security alerts recorded yet.</p>
          <button
            type="button"
            disabled={testing}
            onClick={handleInlineBadKeyTest}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-mono text-xs font-medium text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {testing ? 'Sending Invalid Key…' : 'Test Bad Key'}
          </button>
        </div>
      ) : (
        <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
          {alerts.map((alert, idx) => (
            <li
              key={`${alert.timestamp}-${alert.type}-${idx}`}
              className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-xs font-medium ${
                    ALERT_BADGE[alert.type] ||
                    'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  {alert.type}
                </span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {new Date(alert.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-300">
                {alert.ip ? `IP: ${alert.ip}` : ''}
                {alert.path ? ` • ${alert.path}` : ''}
                {alert.jobId ? ` • Job: ${alert.jobId}` : ''}
                {alert.workerId ? ` • ${alert.workerId}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}