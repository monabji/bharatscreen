import type { TopHit } from "@/lib/types";
import { P, Axes, lin } from "./plot";

const W = 520;
const LEFT = 116;
const TRACK = 316;
const ROW = 34;
const TOP = 42;

/**
 * Identity of every reported hit against the two thresholds that matter. When
 * there are no hits the axis is still drawn, because "0%, and here is the
 * scale it is 0% on" is different from silence.
 */
export function HomologyHits({ hits }: { hits: TopHit[] }) {
  const rows = Math.max(1, hits.length);
  const H = TOP + rows * ROW + 48;
  const xOf = lin([0, 100], [LEFT, LEFT + TRACK]);
  const max = hits.length ? Math.max(...hits.map((hit) => hit.pctId)) : 0;

  const shortLabel = (label: string) =>
    label.length > 16 ? `${label.slice(0, 15)}…` : label;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={
        hits.length
          ? `DNA identity of ${hits.length} reported hit${hits.length === 1 ? "" : "s"} against the 70% and 95% thresholds. Best match ${hits[0].hitId} at ${hits[0].pctId.toFixed(1)}%.`
          : "No hit passed the reporting threshold. The identity scale is shown for reference."
      }
    >
      <title>What the DNA search actually found</title>

      {[0, 50, 70, 95, 100].map((tick) => (
        <g key={tick}>
          <line
            x1={xOf(tick)}
            x2={xOf(tick)}
            y1={TOP - 8}
            y2={TOP + rows * ROW - 12}
            stroke={tick === 70 || tick === 95 ? P.ink : P.rule}
            strokeWidth={tick === 70 || tick === 95 ? 1 : 0.6}
            strokeDasharray={tick === 70 || tick === 95 ? "4 3" : undefined}
          />
          <text
            className="fig-serif"
            x={xOf(tick)}
            y={TOP - 14}
            fontSize="9.5"
            textAnchor="middle"
            fill={tick === 70 || tick === 95 ? P.ink : P.muted}
          >
            {tick}%
          </text>
        </g>
      ))}

      {hits.length ? (
        hits.map((hit, index) => {
          const y = TOP + index * ROW;
          const isBest = hit.pctId === max;
          const above = hit.pctId >= 70;
          return (
            <g key={hit.hitId}>
              <text className="fig-mono" x={0} y={y + 11} fontSize="9" fill={P.muted}>
                {hit.accession || "n/a"}
              </text>
              <text className="fig-sans" x={0} y={y + 23} fontSize="9.5" fill={P.ink}>
                {shortLabel(hit.label)}
              </text>

              <rect
                x={LEFT}
                y={y}
                width={TRACK}
                height={14}
                fill={P.wash}
                stroke={P.rule}
                strokeWidth="0.6"
              />
              <rect
                x={LEFT}
                y={y}
                width={Math.max(1.5, (hit.pctId / 100) * TRACK)}
                height={14}
                fill={above ? P.block : isBest ? P.inkSoft : P.ruleStrong}
                opacity="0.85"
              />
              <text
                className="fig-sans"
                x={LEFT + 5}
                y={y + 10.5}
                fontSize="8"
                fill={above ? P.white : P.inkSoft}
              >
                {hit.hitId}
              </text>
              <text className="fig-serif" x={LEFT + TRACK + 8} y={y + 10} fontSize="10.5" fill={P.ink}>
                {hit.pctId.toFixed(1)}%
              </text>
              <text
                className="fig-mono"
                x={LEFT + TRACK + 8}
                y={y + 22}
                fontSize="7.5"
                fill={P.muted}
              >
                e {formatEvalue(hit.evalue)}
              </text>
            </g>
          );
        })
      ) : (
        <g>
          <rect x={LEFT} y={TOP} width={TRACK} height={14} fill={P.wash} stroke={P.rule} strokeWidth="0.6" />
          <text className="fig-sans" x={LEFT + 6} y={TOP + 10} fontSize="9" fill={P.muted}>
            no hit above the reporting threshold
          </text>
          <text className="fig-serif" x={LEFT + TRACK + 8} y={TOP + 11} fontSize="10.5" fill={P.muted}>
            0%
          </text>
        </g>
      )}

      <text className="fig-sans" x={0} y={H - 18} fontSize="9" fill={P.muted}>
        Dashed lines are policy thresholds: 70% raises REVIEW, 95% is a direct match.
      </text>
      <text className="fig-sans" x={0} y={H - 5} fontSize="9" fill={P.muted}>
        Matches below 70% are still real alignments; the line changes the answer, not the search.
      </text>
    </svg>
  );
}

function formatEvalue(value: number | string | null | undefined) {
  if (value === null || value === undefined) return "n/a";
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return String(value);
  if (number === 0) return "0";
  return number.toExponential(0);
}
