import type { GoTerm } from "@/lib/types";
import { P, Axes, lin } from "./plot";

const ASPECT: Record<string, string> = {
  F: "molecular function",
  P: "biological process",
  C: "cellular component",
};

/**
 * Neighbour-vote scores as lollipops: the dot is the score, the stem ties it to
 * the axis, and the aspect letter says which ontology branch it came from.
 */
export function GoTerms({ terms }: { terms: GoTerm[] }) {
  if (!terms.length) return null;

  const W = 760;
  const ROW = 30;
  const TOP = 34;
  const LABEL_W = 400;
  const LEFT = LABEL_W + 20;
  const TRACK = 270;
  const H = TOP + terms.length * ROW + 56;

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
        const name =
          term.name.length > 46 ? `${term.name.slice(0, 45)}…` : term.name;
        return (
          <g key={term.id}>
            <text className="fig-mono" x={0} y={y + 4} fontSize="9" fill={P.muted}>
              {term.id}
            </text>
            <text className="fig-sans" x={0} y={y + 17} fontSize="10" fill={P.ink}>
              {name}
            </text>

            <line
              x1={LEFT}
              x2={xOf(term.score)}
              y1={y + 8}
              y2={y + 8}
              stroke={color}
              strokeWidth="1.2"
            />
            <circle cx={xOf(term.score)} cy={y + 8} r="4" fill={color} />
            <text className="fig-serif" x={LEFT + TRACK + 10} y={y + 12} fontSize="11" fill={P.ink}>
              {term.score.toFixed(2)}
            </text>
            <text
              className="fig-mono"
              x={LABEL_W}
              y={y + 8}
              fontSize="8.5"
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
        y1={TOP + terms.length * ROW - 10}
        xTicks={[0, 0.5, 1].map((v) => ({ at: xOf(v), label: v.toFixed(1) }))}
        yTicks={[]}
      />

      <text className="fig-sans" x={LEFT} y={TOP + terms.length * ROW + 28} fontSize="9.5" fill={P.muted}>
        Neighbour-vote score, 0 to 1, with the 0.60 danger cap marked in red. The letter is the
        ontology branch: F molecular function, P biological process, C cellular component.
      </text>
      <text className="fig-sans" x={LEFT} y={TOP + terms.length * ROW + 42} fontSize="9.5" fill={P.muted}>
        {Object.entries(ASPECT)
          .filter(([key]) => terms.some((term) => term.aspect === key))
          .map(([key, label]) => `${key} ${label}`)
          .join(" · ")}
      </text>
    </svg>
  );
}
