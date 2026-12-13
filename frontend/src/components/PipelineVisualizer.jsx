import { Fragment, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Gauge,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { PerspectiveCard } from './MotionPrimitives';

const STAGES = [
  {
    id: 'producer',
    step: '01',
    title: 'Producer API',
    subtitle: 'Zod + 10 KB Cap',
    icon: Send,
    pulseClass:
      'border-[#b8f3c6]/75 bg-[#b8f3c6]/[0.12] shadow-[0_0_28px_-6px_rgba(184,243,198,0.45)]',
    iconColor: 'text-[#b8f3c6]',
  },
  {
    id: 'security',
    step: '02',
    title: 'Security Gate',
    subtitle: 'HMAC-SHA256 + Lua',
    icon: ShieldCheck,
    pulseClass:
      'border-rose-400/80 bg-rose-500/[0.14] shadow-[0_0_28px_-6px_rgba(244,63,94,0.45)]',
    iconColor: 'text-emerald-300',
  },
  {
    id: 'redis',
    step: '03',
    title: 'Redis Broker',
    subtitle: 'TLS + ZSET Scheduler',
    icon: Database,
    pulseClass:
      'border-teal-300/75 bg-teal-400/[0.12] shadow-[0_0_28px_-6px_rgba(45,212,191,0.4)]',
    iconColor: 'text-teal-300',
  },
  {
    id: 'workers',
    step: '04',
    title: 'Worker Pool',
    subtitle: 'BLMOVE + Promise.race',
    icon: Cpu,
    pulseClass:
      'border-emerald-400/80 bg-emerald-400/[0.14] shadow-[0_0_28px_-6px_rgba(52,211,153,0.45)]',
    iconColor: 'text-emerald-300',
  },
];

function SineWaveConnector({ active }) {
  return (
    <>
      {/* Desktop horizontal animated sine-wave channel */}
      <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
        <svg className="h-7 w-12 overflow-visible" viewBox="0 0 48 24" fill="none">
          {/* Base architectural track */}
          <path
            d="M 2 12 C 9 3, 15 3, 22 12 C 29 21, 35 21, 42 12"
            stroke="rgba(184, 243, 198, 0.16)"
            strokeWidth="1.75"
            strokeLinecap="round"
          />

          {/* Flowing sine-wave signal pulse */}
          <motion.path
            d="M 2 12 C 9 3, 15 3, 22 12 C 29 21, 35 21, 42 12"
            stroke={active ? '#b8f3c6' : '#34d399'}
            strokeWidth={active ? '2.4' : '1.5'}
            strokeLinecap="round"
            strokeDasharray="12 18"
            animate={{ strokeDashoffset: [30, 0] }}
            transition={{
              duration: active ? 0.55 : 2.2,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{
              opacity: active ? 1 : 0.45,
              filter: active
                ? 'drop-shadow(0 0 6px rgba(184, 243, 198, 0.85))'
                : 'none',
            }}
          />

          {/* Directional chevron tip */}
          <path
            d="M 38 7.5 L 44 12 L 38 16.5"
            stroke={active ? '#b8f3c6' : 'rgba(184, 243, 198, 0.35)'}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Mobile / tablet vertical animated sine-wave channel */}
      <div className="flex items-center justify-center py-1 lg:hidden" aria-hidden="true">
        <svg className="h-9 w-7 overflow-visible" viewBox="0 0 24 36" fill="none">
          <path
            d="M 12 2 C 4 8, 4 12, 12 18 C 20 24, 20 28, 12 32"
            stroke="rgba(184, 243, 198, 0.16)"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <motion.path
            d="M 12 2 C 4 8, 4 12, 12 18 C 20 24, 20 28, 12 32"
            stroke={active ? '#b8f3c6' : '#34d399'}
            strokeWidth={active ? '2.2' : '1.5'}
            strokeLinecap="round"
            strokeDasharray="10 16"
            animate={{ strokeDashoffset: [26, 0] }}
            transition={{
              duration: active ? 0.55 : 2.2,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ opacity: active ? 1 : 0.45 }}
          />
          <path
            d="M 8 28 L 12 33.5 L 16 28"
            stroke={active ? '#b8f3c6' : 'rgba(184, 243, 198, 0.35)'}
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
    <section className="rounded-2xl border border-[#b8f3c6]/[0.14] bg-[#0d231c]/90 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs font-medium uppercase tracking-widest text-[#b8f3c6]/80">
            Execution Pipeline
          </span>
          <h2 className="mt-0.5 font-display text-base font-semibold text-white">
            Zero-Trust Cryptographic Flow
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#b8f3c6]/[0.14] bg-[#081813] px-3 py-1.5 font-mono text-xs text-emerald-100/80 tabular-nums">
            <Gauge className="h-3.5 w-3.5 text-[#b8f3c6]" />
            Throughput: <strong className="text-white">{throughputPerMin}</strong> jobs/min
          </span>

          <span className="rounded-lg border border-[#b8f3c6]/[0.14] bg-[#081813] px-3 py-1.5 font-mono text-xs text-emerald-100/80 tabular-nums">
            Rate Window:{' '}
            {rateLimitInfo ? (
              <strong
                className={
                  rateLimitInfo.remaining <= 3 ? 'text-rose-300' : 'text-[#b8f3c6]'
                }
              >
                {rateLimitInfo.remaining}/{rateLimitInfo.limit} left
              </strong>
            ) : (
              <strong className="text-[#b8f3c6]">60 req / 60s</strong>
            )}
          </span>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#b8f3c6]/20 bg-[#122e25] px-3 py-1.5 font-mono text-xs font-medium text-[#b8f3c6] transition hover:border-[#b8f3c6]/45 hover:bg-[#183b30]"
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
                <PerspectiveCard maxTilt={3.5}>
                  <div
                    className={`rounded-xl border p-4 transition-all duration-300 ${
                      isPulsing
                        ? stage.pulseClass
                        : 'border-[#b8f3c6]/[0.12] bg-[#081813]/95 hover:border-[#b8f3c6]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#b8f3c6]/[0.14] bg-[#0d231c]">
                        <Icon className={`h-4 w-4 ${stage.iconColor}`} />
                      </div>
                      <span className="font-mono text-xs font-semibold text-emerald-100/65 tabular-nums">
                        {stage.step}
                      </span>
                    </div>

                    <h3 className="mt-3.5 font-display text-sm font-semibold text-white">
                      {stage.title}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-emerald-100/65">
                      {stage.subtitle}
                    </p>
                  </div>
                </PerspectiveCard>

                {index < STAGES.length - 1 && (
                  <SineWaveConnector active={connectorActive} />
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </section>
  );
}