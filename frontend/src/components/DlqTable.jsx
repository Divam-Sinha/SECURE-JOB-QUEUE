import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { replayDlqJob } from '../api/client';
import { EXPO_OUT } from './MotionPrimitives';

export default function DlqTable({ jobs = [], onRefresh }) {
  const [replayingId, setReplayingId] = useState(null);

  async function handleReplay(jobId) {
    setReplayingId(jobId);
    try {
      await replayDlqJob(jobId);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('[DLQ] Replay failed:', err.message);
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Dead-Letter Queue (DLQ)
          </h2>
          <p className="text-xs text-slate-400">
            Exhausted retries and HMAC-quarantined jobs available for inspection
            and replay
          </p>
        </div>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh DLQ
        </motion.button>
      </div>

      {jobs.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700/80 p-6 text-center text-xs text-slate-400">
          DLQ is empty. All jobs are healthy.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-3 pr-4 font-medium">Job ID</th>
                <th className="pb-3 pr-4 font-medium">Type</th>
                <th className="pb-3 pr-4 font-medium">Category</th>
                <th className="pb-3 pr-4 font-medium">Failure Reason</th>
                <th className="pb-3 pr-4 font-medium">Failed At</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              <AnimatePresence initial={false}>
                {jobs.map((job) => (
                  <motion.tr
                    key={job.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 30 }}
                    transition={{ duration: 0.35, ease: EXPO_OUT }}
                    className="text-slate-300 transition-colors hover:bg-slate-800/30"
                  >
                    <td className="py-3.5 pr-4 font-mono text-slate-200">
                      {job.id ? `${job.id.slice(0, 8)}…` : 'unknown'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                        {job.type}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                          job.failureCategory === 'security_tamper'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {job.failureCategory || 'failed'}
                      </span>
                    </td>
                    <td className="max-w-xs truncate py-3.5 pr-4 text-slate-400">
                      {job.failureReason}
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-slate-500">
                      {job.failedAt
                        ? new Date(job.failedAt).toLocaleTimeString()
                        : '—'}
                    </td>
                    <td className="py-3.5 text-right">
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        type="button"
                        disabled={replayingId === job.id}
                        onClick={() => handleReplay(job.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {replayingId === job.id ? 'Replaying…' : 'Replay'}
                      </motion.button>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}