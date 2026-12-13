import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { submitJob } from '../api/client';
import { EXPO_OUT } from './MotionPrimitives';

const ALERT_BADGE = {
  tampered_payload: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
  rate_limit_exceeded: 'bg-amber-400/20 text-amber-200 border-amber-400/45',
  invalid_api_key: 'bg-orange-500/20 text-orange-200 border-orange-400/45',
  missing_api_key: 'bg-[#122e25] text-emerald-100 border-[#b8f3c6]/25',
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
    <section className="rounded-2xl border border-[#b8f3c6]/[0.14] bg-[#0d231c]/90 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Security Alerts
          </h2>
          <p className="text-xs text-emerald-100/65">
            Auth rejections, rate-limit blocks &amp; HMAC tamper detections
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 font-mono text-xs font-medium text-rose-200 tabular-nums">
          <ShieldAlert className="h-3.5 w-3.5" />
          {alerts.length} recent
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#b8f3c6]/20 p-5 text-center text-xs text-emerald-100/75">
          <p>No security alerts recorded yet.</p>
          <button
            type="button"
            disabled={testing}
            onClick={handleInlineBadKeyTest}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/45 bg-rose-500/15 px-3 py-1.5 font-mono text-xs font-medium text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {testing ? 'Sending Invalid Key…' : 'Test Bad Key'}
          </button>
        </div>
      ) : (
        <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
            {alerts.map((alert, idx) => (
              <motion.li
                key={`${alert.timestamp}-${alert.type}-${idx}`}
                initial={{ opacity: 0, x: -16, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.35, ease: EXPO_OUT }}
                className="rounded-xl border border-[#b8f3c6]/[0.12] bg-[#081813]/95 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-xs font-medium ${
                      ALERT_BADGE[alert.type] ||
                      'border-[#b8f3c6]/20 bg-[#122e25] text-emerald-100'
                    }`}
                  >
                    {alert.type}
                  </span>
                  <span className="font-mono text-xs text-emerald-100/60 tabular-nums">
                    {new Date(alert.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-emerald-100/80">
                  {alert.ip ? `IP: ${alert.ip}` : ''}
                  {alert.path ? ` • ${alert.path}` : ''}
                  {alert.jobId ? ` • Job: ${alert.jobId}` : ''}
                  {alert.workerId ? ` • ${alert.workerId}` : ''}
                </p>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}