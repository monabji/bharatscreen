import type { GoTerm } from "@/lib/types";
import { P, Axes, lin } from "./plot";

const W = 520;
const ROW = 26;
const TOP = 28;
const LABEL_W = 238;
const LEFT = 246;
const TRACK = 188;

/**
 * Neighbour-vote scores as lollipops: the dot is the score, the stem ties it to
 * the axis, and the aspect letter says which ontology branch it came from.
 */
export function GoTerms({ terms }: { terms: GoTerm[] }) {
  if (!terms.length) return null;

  const H = TOP + terms.length * ROW + 48;
  const xOf = lin([0, 1], [LEFT, LEFT + TRACK]);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${terms.length} predicted Gene Ontology terms. Highest score ${terms[0].score.toFixed(2)} for ${terms[0].name}. Scores are neighbour votes, not p-values.`}
    >
      <title>Predicted function, by neighbour vote</title>

      {terms.map((term, index) => {
        const y = TOP + index * ROW;
        const danger = term.score >= 0.6;
        const color = danger ? P.block : P.inkSoft;
        const name = term.name.length > 34 ? `${term.name.slice(0, 33)}…` : term.name;
        return (
          <g key={term.id}>
            <text className="fig-mono" x={0} y={y + 3} fontSize="8" fill={P.muted}>
              {term.id}
            </text>
            <text className="fig-sans" x={0} y={y + 14} fontSize="9.5" fill={P.ink}>
              {name}
            </text>

            <line x1={LEFT} x2={xOf(term.score)} y1={y + 7} y2={y + 7} stroke={color} strokeWidth="1.2" />
            <circle cx={xOf(term.score)} cy={y + 7} r="3.6" fill={color} />
            <text className="fig-serif" x={LEFT + TRACK + 8} y={y + 10} fontSize="10" fill={P.ink}>
              {term.score.toFixed(2)}
            </text>
            <text
              className="fig-mono"
              x={LABEL_W}
              y={y + 7}
              fontSize="8"
              textAnchor="end"
              fill={P.faint}
            >
              {term.aspect}
            </text>
          </g>
        );
      })}

      <Axes
        x0={LEFT}
        x1={LEFT + TRACK}
        y0={TOP - 10}
        y1={TOP + terms.length * ROW - 12}
        xTicks={[0, 0.5, 1].map((v) => ({ at: xOf(v), label: v.toFixed(1) }))}
        yTicks={[]}
      />

      <text className="fig-sans" x={0} y={H - 18} fontSize="9" fill={P.muted}>
        Neighbour-vote score, 0 to 1. Red is at or above the 0.60 danger cap.
      </text>
      <text className="fig-sans" x={0} y={H - 5} fontSize="9" fill={P.muted}>
        F molecular function · P biological process · C cellular component
      </text>
    </svg>
  );
}
