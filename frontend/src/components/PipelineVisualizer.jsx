import { Fragment, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Gauge,
  Send,
  ShieldCheck,
} from 'lucide-react';

const STAGES = [
  {
    id: 'producer',
    step: '01',
    title: 'Producer API',
    subtitle: 'Zod + 10 KB Cap',
    icon: Send,
    idleBorder: 'border-slate-800',
    pulseBorder: 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_24px_-4px_rgba(34,211,238,0.45)]',
    iconColor: 'text-cyan-400',
  },
  {
    id: 'security',
    step: '02',
    title: 'Security Gate',
    subtitle: 'HMAC-SHA256 + Lua',
    icon: ShieldCheck,
    idleBorder: 'border-slate-800',
    pulseBorder: 'border-rose-400 bg-rose-500/10 shadow-[0_0_24px_-4px_rgba(244,63,94,0.45)]',
    iconColor: 'text-indigo-400',
  },
  {
    id: 'redis',
    step: '03',
    title: 'Redis Broker',
    subtitle: 'TLS + ZSET Scheduler',
    icon: Database,
    idleBorder: 'border-slate-800',
    pulseBorder: 'border-sky-400 bg-sky-500/10 shadow-[0_0_24px_-4px_rgba(56,189,248,0.45)]',
    iconColor: 'text-sky-400',
  },
  {
    id: 'workers',
    step: '04',
    title: 'Worker Pool',
    subtitle: 'BLMOVE + Promise.race',
    icon: Cpu,
    idleBorder: 'border-slate-800',
    pulseBorder: 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_24px_-4px_rgba(52,211,153,0.45)]',
    iconColor: 'text-emerald-400',
  },
];

function FlowConnector({ active }) {
  return (
    <>
      {/* Desktop horizontal SVG arrow */}
      <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
        <svg className="h-6 w-8 overflow-visible" viewBox="0 0 32 24" fill="none">
          <line
            x1="2"
            y1="12"
            x2="25"
            y2="12"
            stroke={active ? '#38bdf8' : '#334155'}
            strokeWidth="2"
            strokeDasharray={active ? '4 3' : undefined}
            className="transition-colors duration-300"
          />
          <path
            d="M21 7L27 12L21 17"
            stroke={active ? '#38bdf8' : '#475569'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-colors duration-300"
          />
        </svg>
      </div>

      {/* Mobile/tablet vertical SVG arrow */}
      <div className="flex items-center justify-center py-0.5 lg:hidden" aria-hidden="true">
        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none">
          <line
            x1="12"
            y1="2"
            x2="12"
            y2="18"
            stroke={active ? '#38bdf8' : '#334155'}
            strokeWidth="2"
          />
          <path
            d="M7 14L12 20L17 14"
            stroke={active ? '#38bdf8' : '#475569'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </>
  );
}

export default function PipelineVisualizer({
  pulsedStages = {},
  throughputPerMin = 0,
  rateLimitInfo = null,
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs font-medium uppercase tracking-wider text-cyan-400">
            Execution Architecture
          </span>
          <h2 className="font-display text-base font-semibold text-white">
            Zero-Trust Cryptographic Job Pipeline
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
            <Gauge className="h-3.5 w-3.5 text-cyan-400" />
            Throughput: <strong className="text-white">{throughputPerMin}</strong> jobs/min
          </span>

          <span className="rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
            Rate Window:{' '}
            {rateLimitInfo ? (
              <strong
                className={
                  rateLimitInfo.remaining <= 3 ? 'text-rose-400' : 'text-emerald-400'
                }
              >
                {rateLimitInfo.remaining}/{rateLimitInfo.limit} left
              </strong>
            ) : (
              <strong className="text-slate-200">60 req / 60s</strong>
            )}
          </span>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            {collapsed ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Expand
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Collapse
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-5 grid grid-cols-1 items-center gap-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
          {STAGES.map((stage, index) => {
            const Icon = stage.icon;
            const isPulsing = Boolean(pulsedStages[stage.id]);
            const nextStage = STAGES[index + 1];
            const connectorActive =
              isPulsing || (nextStage && Boolean(pulsedStages[nextStage.id]));

            return (
              <Fragment key={stage.id}>
                <div
                  className={`rounded-xl border p-4 transition-all duration-300 ${
                    isPulsing
                      ? stage.pulseBorder
                      : `${stage.idleBorder} bg-[#080d1a]/95 hover:border-slate-700`
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90">
                      <Icon className={`h-4 w-4 ${stage.iconColor}`} />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                      {stage.step}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-sm font-semibold text-white">
                    {stage.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-400">
                    {stage.subtitle}
                  </p>
                </div>

                {index < STAGES.length - 1 && (
                  <FlowConnector active={connectorActive} />
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </section>
  );
}