import { Fragment, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { replayDlqJob } from '../api/client';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'processing', label: 'Processing' },
  { id: 'delayed', label: 'Delayed' },
  { id: 'completed', label: 'Completed' },
  { id: 'dlq', label: 'DLQ' },
  { id: 'tampered', label: 'Tampered' },
];

const STATUS_BADGE = {
  pending: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  processing: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  delayed: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300',
  completed: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  dlq: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  tampered: 'border-rose-500/60 bg-rose-500/25 text-rose-200',
};

export default function JobInspector({
  jobs = [],
  activeFilter = 'all',
  onFilterChange,
  onRefresh,
  onRateLimitUpdate,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [replayingId, setReplayingId] = useState(null);

  const filteredJobs =
    activeFilter === 'all'
      ? jobs
      : jobs.filter((job) => job.normalizedStatus === activeFilter);

  async function handleReplay(jobId) {
    setReplayingId(jobId);
    try {
      await replayDlqJob(jobId, onRateLimitUpdate);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('[JobInspector] Replay failed:', err.message);
    } finally {
      setReplayingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/65 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Job Inspector
          </h2>
          <p className="text-xs text-slate-400">
            Click any row to inspect JSON payload &amp; retry history, or replay DLQ jobs
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 font-mono text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
            >
              Filter: {activeFilter.toUpperCase()}
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map((f) => {
          const count =
            f.id === 'all'
              ? jobs.length
              : jobs.filter((j) => j.normalizedStatus === f.id).length;
          const isCurrent = activeFilter === f.id;

          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition tabular-nums ${
                isCurrent
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span>{f.label}</span>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-xs text-slate-300">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredJobs.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700/80 p-8 text-center text-xs text-slate-400">
          No jobs matching <strong className="text-slate-200">{activeFilter.toUpperCase()}</strong>.
          Dispatch a job from the left panel or clear the filter.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 font-mono text-xs uppercase tracking-wider text-slate-400">
                <th className="w-8 pb-3 pr-2 font-medium" aria-label="Expand" />
                <th className="pb-3 pr-3 font-medium">Job ID</th>
                <th className="pb-3 pr-3 font-medium">Type</th>
                <th className="pb-3 pr-3 font-medium">Status</th>
                <th className="pb-3 pr-3 font-medium">Attempts</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredJobs.map((job) => {
                const isExpanded = expandedId === job.id;
                const canReplay =
                  job.normalizedStatus === 'dlq' ||
                  job.normalizedStatus === 'tampered';

                return (
                  <Fragment key={job.id}>
                    <tr
                      onClick={() =>
                        setExpandedId((prev) => (prev === job.id ? null : job.id))
                      }
                      className="cursor-pointer text-slate-300 transition-colors hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-2 text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-200">
                        {job.id ? `${job.id.slice(0, 8)}…` : 'unknown'}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-cyan-300">
                          {job.type}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-xs font-medium ${
                            STATUS_BADGE[job.normalizedStatus] ||
                            'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {job.normalizedStatus}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-300 tabular-nums">
                        {job.attempts ?? 0}/{job.maxRetries ?? '—'}
                      </td>
                      <td
                        className="py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canReplay ? (
                          <button
                            type="button"
                            disabled={replayingId === job.id}
                            onClick={() => handleReplay(job.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {replayingId === job.id ? 'Replaying…' : 'Replay'}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-slate-400">
                            {job.timestampLabel || '—'}
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-950/80">
                        <td colSpan={6} className="p-4">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <span className="font-mono text-xs font-semibold text-slate-300">
                                Payload &amp; Envelope
                              </span>
                              <pre className="mt-1.5 max-h-40 overflow-auto rounded-lg border border-slate-800 bg-[#050811] p-2.5 font-mono text-xs text-slate-300">
                                {JSON.stringify(
                                  {
                                    id: job.id,
                                    type: job.type,
                                    payload: job.payload || {},
                                    timeoutMs: job.timeoutMs,
                                    maxRetries: job.maxRetries,
                                  },
                                  null,
                                  2
                                )}
                              </pre>
                            </div>

                            <div className="space-y-2 font-mono text-xs">
                              <span className="font-semibold text-slate-300">
                                Execution &amp; Retry History
                              </span>
                              <div className="rounded-lg border border-slate-800 bg-[#050811] p-2.5 text-slate-300">
                                <p>
                                  <span className="text-slate-400">Category:</span>{' '}
                                  {job.failureCategory || job.normalizedStatus}
                                </p>
                                <p className="mt-1">
                                  <span className="text-slate-400">Attempts:</span>{' '}
                                  <span className="tabular-nums">
                                    {job.attempts ?? 0} of {job.maxRetries ?? '—'}
                                  </span>
                                </p>
                                {job.failureReason && (
                                  <p className="mt-1 text-rose-300">
                                    <span className="text-slate-400">Reason:</span>{' '}
                                    {job.failureReason}
                                  </p>
                                )}
                                {job.failedAt && (
                                  <p className="mt-1 text-slate-400">
                                    Failed at:{' '}
                                    {new Date(job.failedAt).toLocaleTimeString()}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}