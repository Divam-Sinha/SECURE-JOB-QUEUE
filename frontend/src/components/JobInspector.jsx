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
  pending: 'border-[#b8f3c6]/35 bg-[#b8f3c6]/10 text-[#b8f3c6]',
  processing: 'border-amber-400/45 bg-amber-400/15 text-amber-200',
  delayed: 'border-teal-300/45 bg-teal-400/15 text-teal-200',
  completed: 'border-emerald-400/45 bg-emerald-400/15 text-emerald-200',
  dlq: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
  tampered: 'border-rose-400/75 bg-rose-500/25 text-rose-100',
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
    <section className="rounded-2xl border border-[#b8f3c6]/[0.14] bg-[#0d231c]/90 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#b8f3c6]/80">
            Live Ledger &amp; Quarantine
          </span>
          <h2 className="mt-0.5 font-display text-base font-semibold text-white">
            Job Inspector
          </h2>
          <p className="text-xs text-emerald-100/65">
            Expand any row for JSON envelope &amp; retry history, or replay DLQ jobs
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#b8f3c6]/45 bg-[#b8f3c6]/15 px-2.5 py-1.5 font-mono text-xs font-medium text-[#b8f3c6] hover:bg-[#b8f3c6]/25"
            >
              Filter: {activeFilter.toUpperCase()}
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#b8f3c6]/20 bg-[#122e25] px-3 py-1.5 font-mono text-xs font-medium text-[#b8f3c6] transition hover:border-[#b8f3c6]/45 hover:bg-[#183b30]"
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
                  ? 'border-[#b8f3c6]/70 bg-[#b8f3c6]/15 text-[#b8f3c6]'
                  : 'border-[#b8f3c6]/[0.12] bg-[#081813] text-emerald-100/70 hover:border-[#b8f3c6]/30 hover:text-white'
              }`}
            >
              <span>{f.label}</span>
              <span className="rounded bg-[#122e25] px-1.5 py-0.5 text-xs text-emerald-100/85">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredJobs.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#b8f3c6]/20 p-8 text-center text-xs text-emerald-100/65">
          No jobs matching{' '}
          <strong className="text-[#b8f3c6]">{activeFilter.toUpperCase()}</strong>.
          Dispatch a job on Page 02 or clear the filter.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#b8f3c6]/[0.14] font-mono text-xs uppercase tracking-wider text-emerald-100/65">
                <th className="w-8 pb-3 pr-2 font-medium" aria-label="Expand" />
                <th className="pb-3 pr-3 font-medium">Job ID</th>
                <th className="pb-3 pr-3 font-medium">Type</th>
                <th className="pb-3 pr-3 font-medium">Status</th>
                <th className="pb-3 pr-3 font-medium">Attempts</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#b8f3c6]/[0.08]">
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
                      className="cursor-pointer text-emerald-50/90 transition-colors hover:bg-[#b8f3c6]/[0.04]"
                    >
                      <td className="py-3 pr-2 text-emerald-100/65">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-[#b8f3c6]" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="py-3 pr-3 font-mono text-white">
                        {job.id ? `${job.id.slice(0, 8)}…` : 'unknown'}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded bg-[#122e25] px-2 py-0.5 font-mono text-xs text-[#b8f3c6]">
                          {job.type}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-xs font-medium ${
                            STATUS_BADGE[job.normalizedStatus] ||
                            'border-[#b8f3c6]/20 bg-[#122e25] text-emerald-100'
                          }`}
                        >
                          {job.normalizedStatus}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono text-emerald-100/85 tabular-nums">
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#b8f3c6] px-2.5 py-1 font-mono text-xs font-semibold text-[#081813] transition hover:bg-[#d2f9dc] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {replayingId === job.id ? 'Replaying…' : 'Replay'}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-emerald-100/60 tabular-nums">
                            {job.timestampLabel || '—'}
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#081813]/95">
                        <td colSpan={6} className="p-4">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <span className="font-mono text-xs font-semibold text-[#b8f3c6]">
                                Payload &amp; Envelope
                              </span>
                              <pre className="mt-1.5 max-h-40 overflow-auto rounded-lg border border-[#b8f3c6]/[0.14] bg-[#0d231c] p-2.5 font-mono text-xs text-emerald-50/90">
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
                              <span className="font-semibold text-[#b8f3c6]">
                                Execution &amp; Retry History
                              </span>
                              <div className="rounded-lg border border-[#b8f3c6]/[0.14] bg-[#0d231c] p-2.5 text-emerald-50/90">
                                <p>
                                  <span className="text-emerald-100/60">Category:</span>{' '}
                                  {job.failureCategory || job.normalizedStatus}
                                </p>
                                <p className="mt-1">
                                  <span className="text-emerald-100/60">Attempts:</span>{' '}
                                  <span className="tabular-nums">
                                    {job.attempts ?? 0} of {job.maxRetries ?? '—'}
                                  </span>
                                </p>
                                {job.failureReason && (
                                  <p className="mt-1 text-rose-300">
                                    <span className="text-emerald-100/60">Reason:</span>{' '}
                                    {job.failureReason}
                                  </p>
                                )}
                                {job.failedAt && (
                                  <p className="mt-1 text-emerald-100/65 tabular-nums">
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