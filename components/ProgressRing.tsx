/**
 * Orb progres: cincin persentase bercahaya + cincin orbit putus-putus yang berputar pelan.
 * Semua gerak memakai transform/stroke-dashoffset (ringan); otomatis diam untuk reduced-motion.
 */
export default function ProgressRing({ percent, size = 76 }: { percent: number; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const pad = 9;
  const outer = size + pad * 2;
  return (
    <div
      className="relative shrink-0"
      style={{ width: outer, height: outer }}
      role="img"
      aria-label={`Progres ${clamped} persen`}
    >
      {/* orbit */}
      <svg
        width={outer}
        height={outer}
        viewBox={`0 0 ${outer} ${outer}`}
        className="absolute inset-0 animate-orbit"
        aria-hidden
      >
        <circle
          cx={outer / 2}
          cy={outer / 2}
          r={outer / 2 - 1.5}
          fill="none"
          strokeWidth={1.25}
          strokeDasharray="2 7"
          strokeLinecap="round"
          style={{ stroke: 'color-mix(in srgb, var(--accent) 55%, transparent)' }}
        />
      </svg>
      {/* cincin progres */}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute -rotate-90"
        style={{
          left: pad,
          top: pad,
          filter: 'drop-shadow(0 0 7px color-mix(in srgb, var(--accent) 60%, transparent))',
        }}
        aria-hidden
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="ring-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="ring-bar"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums">
        {clamped}
        <span className="text-[10px] font-medium text-muted">%</span>
      </span>
    </div>
  );
}
