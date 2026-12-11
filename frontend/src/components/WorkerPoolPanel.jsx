import { useState } from 'react';
import { Check, Copy, Server } from 'lucide-react';

export default function WorkerPoolPanel({ workers = [] }) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCommand() {
    try {
      await navigator.clipboard.writeText('npm run worker:dev');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Clipboard copy failed:', err);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/65 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Worker Pool
          </h2>
          <p className="text-xs text-slate-400">
            Concurrent BLMOVE consumers with live Redis heartbeats
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 font-mono text-xs font-medium text-cyan-300 tabular-nums">
          {workers.length} active
        </span>
      </div>

      {workers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700/80 p-6 text-center text-xs text-slate-300">
          <p>No active workers detected. Start the pool inside <code className="font-mono text-slate-200">backend/</code>:</p>
          <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-cyan-300">
            <code>npm run worker:dev</code>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {workers.map((w) => {
            const isBusy = w.status === 'busy';
            return (
              <div
                key={w.workerId}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isBusy
                    ? 'border-amber-500/45 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-950/85'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-200">
                    <Server className="h-3.5 w-3.5 text-slate-400" />
                    {w.workerId}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-medium ${
                      isBusy
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isBusy ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                    {w.status}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between font-mono text-xs text-slate-400 tabular-nums">
                  <span>
                    Processed: <strong className="text-slate-200">{w.processedCount}</strong>
                  </span>
                  <span>
                    Job:{' '}
                    <span className="text-cyan-300">
                      {w.currentJobId ? `${w.currentJobId.slice(0, 8)}…` : 'idle'}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}