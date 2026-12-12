import { AnimatedCounter } from './MotionPrimitives';

const ACTIVE_STYLES = {
  sky: {
    card: 'border-white/25 bg-[#17171C]',
    badge: 'border-white/20 bg-white/10 text-white',
    value: 'text-white',
  },
  amber: {
    card: 'border-amber-400/50 bg-amber-500/[0.07]',
    badge: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    value: 'text-white',
  },
  indigo: {
    card: 'border-indigo-400/50 bg-indigo-500/[0.07]',
    badge: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300',
    value: 'text-white',
  },
  emerald: {
    card: 'border-emerald-400/45 bg-emerald-500/[0.06]',
    badge: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
    value: 'text-white',
  },
  rose: {
    card: 'border-[#FF4D4D]/75 bg-[#FF4D4D]/12 shadow-[0_0_28px_-6px_rgba(255,77,77,0.4)]',
    badge: 'border-[#FF4D4D]/50 bg-[#FF4D4D]/20 text-[#FF7A7A]',
    value: 'text-white',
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
    : 'border-white/[0.08] bg-[#131316] hover:border-white/20';

  const badgeSurface = isActive
    ? activeStyle.badge
    : 'border-white/[0.08] bg-[#0D0D0F] text-zinc-400';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      className={`group w-full rounded-xl border p-4 text-left transition-all duration-300 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] ${cardSurface} ${
        isSelected ? 'ring-1 ring-[#FF4D4D] ring-offset-2 ring-offset-[#0D0D0F]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-300">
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
          isActive ? activeStyle.value : 'text-zinc-200'
        }`}
      >
        <AnimatedCounter value={numericValue} />
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-zinc-400">{subtext}</span>
        <span className="font-mono text-xs text-[#FF4D4D] opacity-0 transition-opacity group-hover:opacity-100">
          {isSelected ? 'Active' : 'Inspect'}
        </span>
      </div>
    </button>
  );
}