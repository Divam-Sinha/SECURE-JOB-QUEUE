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
    pulseClass: 'border-white/60 bg-white/[0.06] shadow-[0_0_24px_-6px_rgba(255,255,255,0.25)]',
    iconColor: 'text-zinc-100',
  },
  {
    id: 'security',
    step: '02',
    title: 'Security Gate',
    subtitle: 'HMAC-SHA256 + Lua',
    icon: ShieldCheck,
    pulseClass: 'border-[#FF4D4D]/75 bg-[#FF4D4D]/12 shadow-[0_0_24px_-6px_rgba(255,77,77,0.45)]',
    iconColor: 'text-[#FF4D4D]',
  },
  {
    id: 'redis',
    step: '03',
    title: 'Redis Broker',
    subtitle: 'TLS + ZSET Scheduler',
    icon: Database,
    pulseClass: 'border-white/60 bg-white/[0.06] shadow-[0_0_24px_-6px_rgba(255,255,255,0.25)]',
    iconColor: 'text-zinc-100',
  },
  {
    id: 'workers',
    step: '04',
    title: 'Worker Pool',
    subtitle: 'BLMOVE + Promise.race',
    icon: Cpu,
    pulseClass: 'border-emerald-400/65 bg-emerald-500/10 shadow-[0_0_24px_-6px_rgba(52,211,153,0.35)]',
    iconColor: 'text-emerald-400',
  },
];

function FlowConnector({ active }) {
  return (
    <>
      <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
        <svg className="h-6 w-8 overflow-visible" viewBox="0 0 32 24" fill="none">
          <line
            x1="2"
            y1="12"
            x2="25"
            y2="12"
            stroke={active ? '#FF4D4D' : '#27272A'}
            strokeWidth="1.75"
            strokeDasharray={active ? '4 3' : undefined}
            className="transition-colors duration-300"
          />
          <path
            d="M21 7L27 12L21 17"
            stroke={active ? '#FF4D4D' : '#3F3F46'}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-colors duration-300"
          />
        </svg>
      </div>

      <div className="flex items-center justify-center py-0.5 lg:hidden" aria-hidden="true">
        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none">
          <line
            x1="12"
            y1="2"
            x2="12"
            y2="18"
            stroke={active ? '#FF4D4D' : '#27272A'}
            strokeWidth="1.75"
          />
          <path
            d="M7 14L12 20L17 14"
            stroke={active ? '#FF4D4D' : '#3F3F46'}
            strokeWidth="1.75"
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
    <section className="rounded-2xl border border-white/[0.08] bg-[#131316] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Execution Pipeline
          </span>
          <h2 className="mt-0.5 font-display text-base font-semibold text-white">
            Zero-Trust Cryptographic Flow
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0D0D0F] px-3 py-1.5 font-mono text-xs text-zinc-300 tabular-nums">
            <Gauge className="h-3.5 w-3.5 text-[#FF4D4D]" />
            Throughput: <strong className="text-white">{throughputPerMin}</strong> jobs/min
          </span>

          <span className="rounded-lg border border-white/[0.08] bg-[#0D0D0F] px-3 py-1.5 font-mono text-xs text-zinc-300 tabular-nums">
            Rate Window:{' '}
            {rateLimitInfo ? (
              <strong
                className={
                  rateLimitInfo.remaining <= 3 ? 'text-[#FF4D4D]' : 'text-emerald-400'
                }
              >
                {rateLimitInfo.remaining}/{rateLimitInfo.limit} left
              </strong>
            ) : (
              <strong className="text-zinc-200">60 req / 60s</strong>
            )}
          </span>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#19191E] px-3 py-1.5 font-mono text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-[#202026]"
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
                      ? stage.pulseClass
                      : 'border-white/[0.08] bg-[#0D0D0F] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#16161A]">
                      <Icon className={`h-4 w-4 ${stage.iconColor}`} />
                    </div>
                    <span className="font-mono text-xs font-medium text-zinc-400 tabular-nums">
                      {stage.step}
                    </span>
                  </div>

                  <h3 className="mt-3.5 font-display text-sm font-semibold text-white">
                    {stage.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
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