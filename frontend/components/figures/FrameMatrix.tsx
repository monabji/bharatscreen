import type { Orf } from "@/lib/types";
import { P, Key } from "./plot";

/**
 * The sequence as a frame-by-position grid. This is the report's equivalent of
 * a codon table: a dense field of small labelled cells, where the shading says
 * which frame carries a called ORF and how strong that ORF's function score is.
 */
export function FrameMatrix({ orfs, lengthNt }: { orfs: Orf[]; lengthNt: number }) {
  if (!orfs.length || !lengthNt) return null;

  const COLS = 20;
  const CELL_W = 22;
  const ROW_H = 19;
  const LEFT = 42;
  const TOP = 24;
  const W = LEFT + COLS * CELL_W;
  const H = TOP + 6 * ROW_H + 58;

  function tone(score: number, covered: boolean) {
    if (!covered) return P.white;
    if (score >= 0.7) return P.block;
    if (score >= 0.3) return P.review;
    return "rgba(28,28,28,0.28)";
  }

  const cells = [1, 2, 3, 4, 5, 6].map((frame) =>
    Array.from({ length: COLS }, (_, col) => {
      const from = (col / COLS) * lengthNt;
      const to = ((col + 1) / COLS) * lengthNt;
      const covering = orfs.filter(
        (orf) => orf.frame === frame && orf.start < to && orf.end > from,
      );
      const score = covering.length
        ? Math.max(...covering.map((orf) => orf.toxinScore ?? 0))
        : 0;
      return { covered: covering.length > 0, score };
    }),
  );

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Frame by position grid of ${lengthNt} nucleotides across six frames and ${COLS} bins. Shaded cells sit inside a reported open reading frame; the shading is the toxin-like function score of that frame's ORF in the bin.`}
    >
      <title>Where coding signal sits, frame by frame</title>

      {["+1", "+2", "+3", "−1", "−2", "−3"].map((label, row) => (
        <g key={label}>
          <text
            className="fig-mono"
            x={0}
            y={TOP + row * ROW_H + 13}
            fontSize="9"
            fill={row > 2 ? P.muted : P.ink}
          >
            {label}
          </text>
          {cells[row].map((cell, col) => (
            <rect
              key={col}
              x={LEFT + col * CELL_W}
              y={TOP + row * ROW_H}
              width={CELL_W}
              height={ROW_H}
              fill={tone(cell.score, cell.covered)}
              stroke={P.white}
              strokeWidth="1"
            />
          ))}
        </g>
      ))}

      <rect
        x={LEFT}
        y={TOP}
        width={COLS * CELL_W}
        height={6 * ROW_H}
        fill="none"
        stroke={P.rule}
        strokeWidth="0.8"
      />

      {[0, 0.5, 1].map((frac) => (
        <g key={frac}>
          <line
            x1={LEFT + frac * COLS * CELL_W}
            x2={LEFT + frac * COLS * CELL_W}
            y1={TOP + 6 * ROW_H}
            y2={TOP + 6 * ROW_H + 4}
            stroke={P.ink}
            strokeWidth="0.8"
          />
          <text
            className="fig-serif"
            x={LEFT + frac * COLS * CELL_W}
            y={TOP + 6 * ROW_H + 16}
            fontSize="9"
            textAnchor={frac === 0 ? "start" : frac === 1 ? "end" : "middle"}
            fill={P.muted}
          >
            {Math.round(frac * lengthNt).toLocaleString()}
          </text>
        </g>
      ))}
      <text
        className="fig-serif"
        x={LEFT + (COLS * CELL_W) / 2}
        y={TOP + 6 * ROW_H + 30}
        fontSize="9.5"
        fontStyle="italic"
        textAnchor="middle"
        fill={P.inkSoft}
      >
        nucleotide position
      </text>

      <g transform={`translate(0, ${TOP + 6 * ROW_H + 48})`}>
        <Key x={0} y={0} kind="square" color="rgba(28,28,28,0.28)" label="ORF, under 0.30" />
        <Key x={140} y={0} kind="square" color={P.review} label="0.30–0.70" />
        <Key x={255} y={0} kind="square" color={P.block} label="≥ 0.70" />
        <rect x={344} y={-4} width="8" height="8" fill={P.white} stroke={P.rule} />
        <text className="fig-sans" x={358} y={3.5} fontSize="10" fill={P.inkSoft}>
          no ORF
        </text>
      </g>
    </svg>
  );
}
