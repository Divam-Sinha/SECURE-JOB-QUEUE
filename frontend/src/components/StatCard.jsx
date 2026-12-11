const ACTIVE_STYLES = {
  sky: {
    card: 'border-sky-500/60 bg-sky-500/10 shadow-[0_0_24px_-6px_rgba(14,165,233,0.35)]',
    badge: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    value: 'text-white',
  },
  amber: {
    card: 'border-amber-500/60 bg-amber-500/10 shadow-[0_0_24px_-6px_rgba(245,158,11,0.35)]',
    badge: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    value: 'text-white',
  },
  indigo: {
    card: 'border-indigo-500/60 bg-indigo-500/10 shadow-[0_0_24px_-6px_rgba(99,102,241,0.35)]',
    badge: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300',
    value: 'text-white',
  },
  emerald: {
    card: 'border-emerald-500/50 bg-emerald-500/10 shadow-[0_0_24px_-6px_rgba(16,185,129,0.28)]',
    badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    value: 'text-white',
  },
  rose: {
    card: 'border-rose-500/75 bg-rose-500/15 shadow-[0_0_28px_-4px_rgba(244,63,94,0.45)]',
    badge: 'border-rose-500/50 bg-rose-500/20 text-rose-300',
    value: 'text-rose-100',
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
    : 'border-slate-800 bg-slate-900/65 hover:border-slate-700';

  const badgeSurface = isActive
    ? activeStyle.badge
    : 'border-slate-800 bg-slate-950/80 text-slate-400';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      className={`group w-full rounded-xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${cardSurface} ${
        isSelected ? 'ring-2 ring-cyan-400/80 ring-offset-2 ring-offset-[#050811]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300">
          {label}
        </span>
        {Icon && (
          <span className={`rounded-md border p-1.5 transition-colors ${badgeSurface}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      <p
        className={`mt-2.5 font-display text-3xl font-bold tracking-tight tabular-nums ${
          isActive ? activeStyle.value : 'text-slate-200'
        }`}
      >
        {numericValue.toLocaleString()}
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-400">{subtext}</span>
        <span className="font-mono text-xs text-cyan-400 opacity-0 transition-opacity group-hover:opacity-100">
          {isSelected ? 'Filtered' : 'Filter'}
        </span>
      </div>
    </button>
  );
}