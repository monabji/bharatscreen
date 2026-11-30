import gfpJson from "@/public/data/examples/gfp.json";
import type { CachedExample, Orf } from "@/lib/types";
import { P } from "./plot";

const gfp = gfpJson as unknown as CachedExample;
const orfs: Orf[] = gfp.result.orfs;
const lengthNt = gfp.result.input?.lengthNt ?? 900;

const LEFT = 62;
const RIGHT = 858;
const TOP = 34;
const ROW_H = 25;
const PW = RIGHT - LEFT;

const xOf = (nt: number) => LEFT + (nt / lengthNt) * PW;

function rowFor(orf: Orf): number {
  return Math.min(5, Math.max(0, orf.frame - 1));
}

function tone(score?: number): string {
  if ((score ?? 0) >= 0.7) return P.block;
  if ((score ?? 0) >= 0.3) return P.review;
  return "rgba(28,28,28,0.22)";
}

export function SixFrames() {
  const longest = [...orfs].sort((a, b) => b.lengthAa - a.lengthAa)[0];

  return (
    <svg
      viewBox="0 0 900 244"
      role="img"
      aria-label={`The same ${lengthNt} nucleotide sequence read in six frames. ${orfs.length} reading frames contain a usable open reading frame. The longest runs from base ${longest?.start} to ${longest?.end} on frame ${longest?.frame}, ${longest?.lengthAa} amino acids.`}
    >
      <title>Six ways to read one sequence</title>

      {["+1", "+2", "+3", "−1", "−2", "−3"].map((label, i) => {
        const y = TOP + i * ROW_H;
        const reverse = i > 2;
        return (
          <g key={label}>
            <text
              className="fig-mono"
              x={0}
              y={y + 5}
              fontSize="9.5"
              fill={reverse ? P.muted : P.ink}
            >
              {label}
            </text>
            <text className="fig-sans" x={24} y={y + 5} fontSize="8.5" fill={P.faint}>
              {reverse ? "←" : "→"}
            </text>
            <line x1={LEFT} x2={RIGHT} y1={y} y2={y} stroke={P.rule} strokeWidth="0.7" />
          </g>
        );
      })}

      <line
        x1={LEFT}
        x2={RIGHT}
        y1={TOP + 3 * ROW_H - ROW_H / 2 - 2}
        y2={TOP + 3 * ROW_H - ROW_H / 2 - 2}
        stroke={P.ruleStrong}
        strokeWidth="0.7"
        strokeDasharray="2 3"
      />
      <text
        className="fig-serif"
        x={RIGHT}
        y={TOP + 3 * ROW_H - ROW_H / 2 - 7}
        fontSize="9"
        fontStyle="italic"
        textAnchor="end"
        fill={P.muted}
      >
        the reverse strand, read in the opposite direction
      </text>

      {orfs.map((orf) => {
        const row = rowFor(orf);
        const y = TOP + row * ROW_H - 5;
        const x1 = xOf(orf.start);
        const x2 = xOf(orf.end);
        const isLongest = longest && orf.id === longest.id;
        return (
          <g key={orf.id}>
            <rect
              x={x1}
              y={y}
              width={Math.max(2, x2 - x1)}
              height={11}
              fill={tone(orf.toxinScore)}
              stroke={isLongest ? P.ink : P.muted}
              strokeWidth={isLongest ? 1.1 : 0.7}
            />
            {x2 - x1 > 70 ? (
              <text
                className="fig-sans"
                x={(x1 + x2) / 2}
                y={y + 8}
                fontSize="8.5"
                textAnchor="middle"
                fill={P.white}
              >
                {orf.lengthAa} aa
              </text>
            ) : null}
            {isLongest ? (
              <g>
                <line
                  x1={(x1 + x2) / 2}
                  x2={(x1 + x2) / 2}
                  y1={y + 12}
                  y2={y + 30}
                  stroke={P.ink}
                  strokeWidth="0.8"
                />
                <text
                  className="fig-serif"
                  x={(x1 + x2) / 2}
                  y={y + 42}
                  fontSize="10"
                  textAnchor="middle"
                  fill={P.ink}
                >
                  {orf.id}: {orf.lengthAa} aa on frame {orf.frame}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}

      {[0, 150, 300, 450, 600, 750, 900].map((nt) => (
        <g key={nt}>
          <line
            x1={xOf(nt)}
            x2={xOf(nt)}
            y1={TOP + 6 * ROW_H - 6}
            y2={TOP + 6 * ROW_H}
            stroke={P.ink}
            strokeWidth="0.8"
          />
          <text
            className="fig-serif"
            x={xOf(nt)}
            y={TOP + 6 * ROW_H + 14}
            fontSize="9.5"
            textAnchor="middle"
            fill={P.muted}
          >
            {nt}
          </text>
        </g>
      ))}
      <text
        className="fig-serif"
        x={(LEFT + RIGHT) / 2}
        y={TOP + 6 * ROW_H + 30}
        fontSize="10"
        fontStyle="italic"
        textAnchor="middle"
        fill={P.inkSoft}
      >
        nucleotide position
      </text>

      <text className="fig-sans" x={0} y={TOP + 6 * ROW_H + 56} fontSize="9.5" fill={P.muted}>
        Green fluorescent protein, {lengthNt} nt. Only one reading is the gene someone meant to
        order. The screen does not guess which one; it scores all {orfs.length}.
      </text>
    </svg>
  );
}
