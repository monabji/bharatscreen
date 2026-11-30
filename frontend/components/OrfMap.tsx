import type { Orf } from "@/lib/types";
import { P } from "./figures/plot";

/**
 * All six reading frames, with every reported ORF placed on its own frame.
 * Arrows point in the direction the frame is read, so the reverse strand is
 * legible without a legend.
 */
export function OrfMap({ orfs, lengthNt }: { orfs: Orf[]; lengthNt: number }) {
  if (!orfs.length || !lengthNt) return null;

  const W = 900;
  const LEFT = 62;
  const RIGHT = 860;
  const TOP = 30;
  const ROW_H = 26;
  const PW = RIGHT - LEFT;
  const height = TOP + 6 * ROW_H + 34;

  const xOf = (nt: number) => LEFT + (Math.min(nt, lengthNt) / lengthNt) * PW;
  const yOf = (frame: number) => TOP + (Math.min(5, Math.max(0, frame - 1))) * ROW_H;

  function tone(score?: number): string {
    if ((score ?? 0) >= 0.7) return P.block;
    if ((score ?? 0) >= 0.3) return P.review;
    return "rgba(28,28,28,0.2)";
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={`Map of ${orfs.length} open reading frames across ${lengthNt} nucleotides. Each segment sits on its own reading frame, from ${"+"}1 to ${"−"}3. Fill colour shows the toxin-like function score: ${orfs.filter((o) => (o.toxinScore ?? 0) >= 0.7).length} in the block range, ${orfs.filter((o) => (o.toxinScore ?? 0) >= 0.3 && (o.toxinScore ?? 0) < 0.7).length} in the review range, the rest below.`}
    >
      <title>Open reading frames by frame and strand</title>

      {[1, 2, 3, 4, 5, 6].map((frame) => {
        const y = yOf(frame);
        const reverse = frame > 3;
        return (
          <g key={frame}>
            <text className="fig-mono" x={0} y={y + 5} fontSize="9.5" fill={reverse ? P.muted : P.ink}>
              {reverse ? "−" : "+"}
              {((frame - 1) % 3) + 1}
            </text>
            <line x1={LEFT} x2={RIGHT} y1={y} y2={y} stroke={P.rule} strokeWidth="0.6" />
          </g>
        );
      })}

      {orfs.map((orf) => {
        const y = yOf(orf.frame) - 5;
        const x1 = xOf(orf.start);
        const x2 = xOf(orf.end);
        const width = Math.max(2, x2 - x1);
        const h = 11;
        const reverse = orf.strand === "-" || orf.frame > 3;
        const head = Math.min(7, Math.max(3, width * 0.25));
        const points = reverse
          ? `${x2},${y} ${x1 + head},${y} ${x1},${y + h / 2} ${x1 + head},${y + h} ${x2},${y + h}`
          : `${x1},${y} ${x2 - head},${y} ${x2},${y + h / 2} ${x2 - head},${y + h} ${x1},${y + h}`;

        return (
          <g key={orf.id}>
            <polygon points={points} fill={tone(orf.toxinScore)} stroke={P.inkSoft} strokeWidth="0.6" />
            {width > 62 ? (
              <text
                className="fig-sans"
                x={(x1 + x2) / 2}
                y={y + 8}
                fontSize="8"
                textAnchor="middle"
                fill={(orf.toxinScore ?? 0) >= 0.3 ? P.white : P.ink}
              >
                {orf.lengthAa} aa
              </text>
            ) : null}
          </g>
        );
      })}

      <line
        x1={LEFT}
        x2={RIGHT}
        y1={TOP + 3 * ROW_H - ROW_H / 2 - 1}
        y2={TOP + 3 * ROW_H - ROW_H / 2 - 1}
        stroke={P.ruleStrong}
        strokeWidth="0.7"
        strokeDasharray="2 3"
      />

      {[0, lengthNt / 2, lengthNt].map((nt, index) => (
        <g key={nt}>
          <line
            x1={xOf(nt)}
            x2={xOf(nt)}
            y1={TOP + 6 * ROW_H - 5}
            y2={TOP + 6 * ROW_H}
            stroke={P.ink}
            strokeWidth="0.8"
          />
          <text
            className="fig-serif"
            x={xOf(nt)}
            y={TOP + 6 * ROW_H + 14}
            fontSize="9.5"
            textAnchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
            fill={P.muted}
          >
            {Math.round(nt).toLocaleString()} nt
          </text>
        </g>
      ))}
    </svg>
  );
}
