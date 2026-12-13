import { useState } from 'react';
import { Check, Copy, Server } from 'lucide-react';
import { PerspectiveCard } from './MotionPrimitives';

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
    <section className="rounded-2xl border border-[#b8f3c6]/[0.14] bg-[#0d231c]/90 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Worker Pool
          </h2>
          <p className="text-xs text-emerald-100/65">
            Concurrent BLMOVE consumers with live Redis heartbeats
          </p>
        </div>
        <span className="rounded-full border border-[#b8f3c6]/25 bg-[#081813] px-3 py-1 font-mono text-xs font-medium text-[#b8f3c6] tabular-nums">
          {workers.length} active
        </span>
      </div>

      {workers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#b8f3c6]/20 p-5 text-center text-xs text-emerald-100/75">
          <p>
            No active workers detected. Start the pool inside{' '}
            <code className="font-mono text-[#b8f3c6]">backend/</code>:
          </p>
          <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-[#b8f3c6]/20 bg-[#081813] px-3 py-1.5 font-mono text-xs text-[#b8f3c6]">
            <code>npm run worker:dev</code>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1 rounded border border-[#b8f3c6]/25 bg-[#122e25] px-2 py-0.5 text-xs font-medium text-emerald-50 transition hover:bg-[#183b30]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#b8f3c6]" />
                  <span className="text-[#b8f3c6]">Copied</span>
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
              <PerspectiveCard key={w.workerId} maxTilt={3.5}>
                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isBusy
                      ? 'border-amber-400/55 bg-amber-400/[0.09]'
                      : 'border-[#b8f3c6]/[0.14] bg-[#081813]/95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-white">
                      <Server className="h-3.5 w-3.5 text-[#b8f3c6]/80" />
                      {w.workerId}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-medium ${
                        isBusy
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-[#b8f3c6]/15 text-[#b8f3c6]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isBusy ? 'animate-pulse bg-amber-400' : 'bg-[#b8f3c6]'
                        }`}
                      />
                      {w.status}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between font-mono text-xs text-emerald-100/70 tabular-nums">
                    <span>
                      Processed:{' '}
                      <strong className="text-white">{w.processedCount}</strong>
                    </span>
                    <span>
                      Job:{' '}
                      <span className="text-[#b8f3c6]">
                        {w.currentJobId ? `${w.currentJobId.slice(0, 8)}…` : 'idle'}
                      </span>
                    </span>
                  </div>
                </div>
              </PerspectiveCard>
            );
          })}
        </div>
      )}
    </section>
  );
}