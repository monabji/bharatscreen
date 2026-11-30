import { P, Axes, lin } from "./plot";

function formatMs(ms: number) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

/**
 * The two scoring branches are independent and run in parallel, so the slower
 * one sets the floor on wall time. Drawing that is more honest than a single
 * "took 4 s" number.
 */
export function RunRecord({
  homologyMs,
  functionMs,
}: {
  homologyMs?: number | null;
  functionMs?: number | null;
}) {
  const branches = [
    { label: "DNA homology", note: "MMseqs2 against the reference set", ms: homologyMs },
    { label: "Function scoring", note: "protein model, GO vote, fold proxy", ms: functionMs },
  ].filter((row): row is { label: string; note: string; ms: number } => typeof row.ms === "number");

  if (!branches.length) return null;

  const max = Math.max(...branches.map((row) => row.ms)) * 1.08;
  const W = 760;
  const H = 152;
  const LEFT = 170;
  const TRACK = 460;
  const xOf = lin([0, max], [LEFT, LEFT + TRACK]);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Branch timings: ${branches
        .map((row) => `${row.label} ${formatMs(row.ms)}`)
        .join(", ")}. The branches run in parallel, so the slower one sets the floor on total time.`}
    >
      <title>How long each branch took</title>

      <Axes
        x0={LEFT}
        x1={LEFT + TRACK}
        y0={18}
        y1={92}
        xTicks={[0, max / 2, max].map((v) => ({
          at: xOf(v),
          label: formatMs(v),
        }))}
        yTicks={[]}
        gridX
      />

      {branches.map((row, index) => {
        const y = 30 + index * 40;
        const slowest = row.ms === Math.max(...branches.map((b) => b.ms));
        return (
          <g key={row.label}>
            <text className="fig-sans" x={0} y={y + 4} fontSize="10.5" fill={P.ink}>
              {row.label}
            </text>
            <text className="fig-sans" x={0} y={y + 17} fontSize="8.8" fill={P.muted}>
              {row.note}
            </text>
            <rect x={LEFT} y={y - 7} width={TRACK} height={15} fill={P.wash} stroke={P.rule} strokeWidth="0.6" />
            <rect
              x={LEFT}
              y={y - 7}
              width={Math.max(2, xOf(row.ms) - LEFT)}
              height={15}
              fill={slowest ? P.ink : P.ruleStrong}
              opacity={slowest ? 0.85 : 0.6}
            />
            <text className="fig-serif" x={LEFT + TRACK + 10} y={y + 4} fontSize="11.5" fill={P.ink}>
              {formatMs(row.ms)}
            </text>
          </g>
        );
      })}

      <text className="fig-sans" x={0} y={124} fontSize="9.5" fill={P.muted}>
        The branches run in parallel. The slower one sets the floor on total wall time, which is why
        function scoring dominates a run.
      </text>
      <text className="fig-sans" x={0} y={138} fontSize="9.5" fill={P.muted}>
        Times are measured on this run and stored with it, not estimated.
      </text>
    </svg>
  );
}
