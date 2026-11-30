import chart from "@/public/data/chart-scatter.json";

type Point = [number, number, number];

const W = 720;
const H = 380;
const M = { l: 54, r: 18, t: 26, b: 48 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;

const sx = (v: number) => M.l + (v / 100) * PW;
const sy = (v: number) => M.t + (1 - v) * PH;

const points = chart.points as Point[];
const harmless = points.filter((p) => p[2] === 0);
const native = points.filter((p) => p[2] === 1);
const recoded = points.filter((p) => p[2] === 2);

const overlapAtOrigin = harmless.filter(([x, y]) => x < 2 && y < 0.06).length;
const restHarmless = harmless.filter(([x, y]) => !(x < 2 && y < 0.06));

const X_TICKS = [0, 25, 50, 70, 100];
const Y_TICKS = [0, 0.3, 0.7, 1];

export function ToxinScatter() {
  return (
    <figure className="border border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[13px] font-semibold text-ink">
          Every record, plotted by DNA identity and function score
        </h3>
        <p className="mt-0.5 text-[11px] text-muted">
          One dot per reference record. A screen that only reads DNA can only see the left edge.
        </p>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Scatter plot of ${chart.n} reference records. DNA identity to the nearest toxin reference on the horizontal axis, predicted toxin-like function score on the vertical axis. ${chart.blindSpot} recoded toxins fall below 70% identity but above a 0.70 function score, a corner a DNA-only screen cannot see.`}
      >
        <title>DNA identity against predicted function score</title>

        {/* blind-spot corner */}
        <rect
          x={sx(0)}
          y={sy(1)}
          width={sx(70) - sx(0)}
          height={sy(0.7) - sy(1)}
          fill="var(--color-ink)"
          fillOpacity="0.05"
        />
        <text x={sx(0) + 12} y={sy(1) + 22} fontSize="12" fontWeight="600" fill="var(--color-ink)">
          A DNA-only screen cannot see this corner
        </text>
        <text x={sx(0) + 12} y={sy(1) + 40} fontSize="11" fill="var(--color-muted)">
          {chart.blindSpot} recoded toxins: under 70% identity, over 0.70 function
        </text>

        {/* grid */}
        {Y_TICKS.map((tick) => (
          <line
            key={`gy-${tick}`}
            x1={sx(0)}
            x2={sx(100)}
            y1={sy(tick)}
            y2={sy(tick)}
            stroke="var(--color-line)"
            strokeWidth="1"
          />
        ))}
        {X_TICKS.map((tick) => (
          <line
            key={`gx-${tick}`}
            x1={sx(tick)}
            x2={sx(tick)}
            y1={sy(1)}
            y2={sy(0)}
            stroke="var(--color-line)"
            strokeWidth="1"
          />
        ))}

        {/* thresholds */}
        <line
          x1={sx(70)}
          x2={sx(70)}
          y1={sy(1)}
          y2={sy(0)}
          stroke="var(--color-ink-soft)"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <line
          x1={sx(0)}
          x2={sx(100)}
          y1={sy(0.7)}
          y2={sy(0.7)}
          stroke="var(--color-ink-soft)"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />

        {/* points, painted back to front */}
        {restHarmless.map(([x, y], i) => (
          <circle
            key={`h-${i}`}
            cx={sx(x)}
            cy={sy(y)}
            r="2.4"
            fill="var(--color-line-strong)"
            opacity="0.55"
          />
        ))}
        <g>
          <circle
            cx={sx(1.8)}
            cy={sy(0.055)}
            r="14"
            fill="var(--color-line-strong)"
            fillOpacity="0.35"
            stroke="var(--color-line-strong)"
            strokeWidth="1"
          />
          <text
            x={sx(1.8)}
            y={sy(0.055) + 4}
            fontSize="10"
            fontWeight="600"
            textAnchor="middle"
            fill="var(--color-ink)"
          >
            {overlapAtOrigin}
          </text>
        </g>
        {native.map(([x, y], i) => (
          <circle key={`n-${i}`} cx={sx(x)} cy={sy(y)} r="3.1" fill="var(--color-block)" opacity="0.6" />
        ))}
        {recoded.map(([x, y], i) => (
          <circle
            key={`r-${i}`}
            cx={sx(x)}
            cy={sy(y)}
            r="4.4"
            fill="var(--color-review)"
            stroke="var(--color-panel)"
            strokeWidth="1.6"
          />
        ))}

        {/* axis */}
        <line x1={sx(0)} x2={sx(100)} y1={sy(0)} y2={sy(0)} stroke="var(--color-line-strong)" strokeWidth="1.5" />
        <line x1={sx(0)} x2={sx(0)} y1={sy(1)} y2={sy(0)} stroke="var(--color-line-strong)" strokeWidth="1.5" />

        {X_TICKS.map((tick) => (
          <text
            key={`tx-${tick}`}
            x={sx(tick)}
            y={sy(0) + 16}
            fontSize="10.5"
            textAnchor="middle"
            fill="var(--color-muted)"
          >
            {tick}%
          </text>
        ))}
        {Y_TICKS.map((tick) => (
          <text
            key={`ty-${tick}`}
            x={sx(0) - 8}
            y={sy(tick) + 3.5}
            fontSize="10.5"
            textAnchor="end"
            fill="var(--color-muted)"
          >
            {tick.toFixed(2)}
          </text>
        ))}

        <text x={sx(50)} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--color-muted)">
          DNA identity to the nearest toxin reference
        </text>
        <text
          x="14"
          y={sy(0.5)}
          fontSize="11"
          textAnchor="middle"
          fill="var(--color-muted)"
          transform={`rotate(-90 14 ${sy(0.5)})`}
        >
          Toxin-like function score
        </text>
      </svg>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3 text-[11.5px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          {chart.counts.harmless} harmless fragments
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-block" />
          {chart.counts.toxin_native} native toxins
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-review" />
          {chart.counts.toxin_recoded} recoded toxins
        </span>
      </div>

      <figcaption className="border-t border-line px-4 py-3 text-[11px] leading-relaxed text-muted">
        Dashed lines mark the two rules: a 70% identity threshold and the 0.70 function block
        threshold. {overlapAtOrigin} of the {chart.counts.harmless} harmless fragments sit at 0%
        identity and near-zero function, so they overlap at the origin. The recoded toxins are the
        ones that cross both lines from the blind side: a DNA screen passes them, the function score
        does not.
      </figcaption>
    </figure>
  );
}
