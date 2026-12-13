import { AnimatedCounter, PerspectiveCard } from './MotionPrimitives';

const ACTIVE_STYLES = {
  sky: {
    card: 'border-[#b8f3c6]/55 bg-[#b8f3c6]/[0.09] shadow-[0_0_28px_-6px_rgba(184,243,198,0.32)]',
    badge: 'border-[#b8f3c6]/40 bg-[#b8f3c6]/15 text-[#b8f3c6]',
    value: 'text-white',
  },
  amber: {
    card: 'border-amber-400/60 bg-amber-400/[0.09] shadow-[0_0_26px_-6px_rgba(251,191,36,0.3)]',
    badge: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
    value: 'text-white',
  },
  indigo: {
    card: 'border-teal-300/60 bg-teal-400/[0.09] shadow-[0_0_26px_-6px_rgba(45,212,191,0.3)]',
    badge: 'border-teal-300/40 bg-teal-400/15 text-teal-200',
    value: 'text-white',
  },
  emerald: {
    card: 'border-emerald-400/60 bg-emerald-400/[0.09] shadow-[0_0_26px_-6px_rgba(52,211,153,0.3)]',
    badge: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300',
    value: 'text-white',
  },
  rose: {
    card: 'border-rose-400/80 bg-rose-500/[0.14] shadow-[0_0_30px_-4px_rgba(244,63,94,0.45)]',
    badge: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    value: 'text-rose-50',
  },
};

export default function StatCard({
  label,
  value = 0,
  subtext,
  accent = 'sky',
  icon: Icon,
  isSelected = false,
  onClick,
}) {
  const numericValue = Number(value) || 0;
  const isActive = numericValue > 0;
  const activeStyle = ACTIVE_STYLES[accent] || ACTIVE_STYLES.sky;

  const cardSurface = isActive
    ? activeStyle.card
    : 'border-[#b8f3c6]/[0.12] bg-[#0d231c]/90 hover:border-[#b8f3c6]/30';

  const badgeSurface = isActive
    ? activeStyle.badge
    : 'border-[#b8f3c6]/[0.12] bg-[#081813] text-emerald-200/70';

  return (
    <PerspectiveCard maxTilt={5}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isSelected}
        className={`group w-full rounded-xl border p-4 text-left backdrop-blur-sm transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8f3c6] ${cardSurface} ${
          isSelected
            ? 'ring-1 ring-[#b8f3c6] ring-offset-2 ring-offset-[#081813]'
            : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-100/80">
            {label}
          </span>
          {Icon && (
            <span className={`rounded-lg border p-1.5 transition-colors ${badgeSurface}`}>
              <Icon className="h-3.5 w-3.5" />
            </span>
          )}
        </div>

        <p
          className={`mt-3 font-display text-3xl font-bold tracking-tight tabular-nums ${
            isActive ? activeStyle.value : 'text-emerald-50/90'
          }`}
        >
          <AnimatedCounter value={numericValue} />
        </p>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-emerald-100/65">{subtext}</span>
          <span className="font-mono text-xs font-medium text-[#b8f3c6] opacity-0 transition-opacity group-hover:opacity-100">
            {isSelected ? 'Filtered' : 'Inspect'}
          </span>
        </div>
      </button>
    </PerspectiveCard>
  );
}