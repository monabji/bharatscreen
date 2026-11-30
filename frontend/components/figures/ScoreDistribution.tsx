import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { P, Axes, Key, lin } from "./plot";

const data = benchmarkJson as unknown as BenchmarkData;
const rows = data.rows;

const BINS = 20;
const toxins = rows.filter((r) => r.cohort === "toxin" || r.cohort === "recoded");
const harmless = rows.filter((r) => r.cohort === "background" || r.cohort === "negative");

function histogram(values: number[]): number[] {
  const counts = new Array(BINS).fill(0) as number[];
  for (const value of values) {
    const index = Math.min(BINS - 1, Math.max(0, Math.floor(value * BINS)));
    counts[index] += 1;
  }
  return counts.map((count) => count / Math.max(1, values.length));
}

const toxinHist = histogram(toxins.map((r) => r.toxin_score));
const harmlessHist = histogram(harmless.map((r) => r.toxin_score));

const W = 820;
const H = 320;
const M = { l: 66, r: 20, t: 24, b: 74 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;

const maxFrac = Math.max(...toxinHist, ...harmlessHist);
const xOf = lin([0, 1], [M.l, M.l + PW]);
const yOf = lin([0, maxFrac], [M.t + PH, M.t]);
const binW = PW / BINS;

export function ScoreDistribution() {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Distribution of toxin-like function scores across ${rows.length} benchmark records. Harmless records concentrate near zero. Toxin and recoded toxin records concentrate above 0.70, with overlap around the 0.30 review threshold.`}
    >
      <title>Where toxin and harmless scores fall</title>

      <Axes
        x0={M.l}
        x1={M.l + PW}
        y0={M.t}
        y1={M.t + PH}
        xTicks={[0, 0.3, 0.5, 0.7, 1].map((v) => ({ at: xOf(v), label: v.toFixed(2).replace("0.", ".") }))}
        yTicks={[0, 0.1, 0.2, 0.3]
          .filter((v) => v <= maxFrac)
          .map((v) => ({ at: yOf(v), label: `${Math.round(v * 100)}%` }))}
        xTitle="toxin-like function score"
        yTitle="share of each cohort"
        gridY
      />

      {harmlessHist.map((frac, i) =>
        frac > 0 ? (
          <rect
            key={`h-${i}`}
            x={xOf(i / BINS) + 0.6}
            y={yOf(frac)}
            width={binW / 2 - 1.2}
            height={yOf(0) - yOf(frac)}
            fill={P.ink}
            opacity="0.28"
          />
        ) : null,
      )}

      {toxinHist.map((frac, i) =>
        frac > 0 ? (
          <rect
            key={`t-${i}`}
            x={xOf(i / BINS) + binW / 2 + 0.6}
            y={yOf(frac)}
            width={binW / 2 - 1.2}
            height={yOf(0) - yOf(frac)}
            fill={P.block}
            opacity="0.78"
          />
        ) : null,
      )}

      {[
        { v: 0.3, label: "review 0.30" },
        { v: 0.7, label: "block 0.70" },
      ].map((line) => (
        <g key={line.v}>
          <line
            x1={xOf(line.v)}
            x2={xOf(line.v)}
            y1={M.t}
            y2={M.t + PH}
            stroke={P.ink}
            strokeWidth="0.9"
            strokeDasharray="4 3"
          />
          <text
            className="fig-serif"
            x={xOf(line.v) + 5}
            y={M.t + 12}
            fontSize="9.5"
            fill={P.inkSoft}
          >
            {line.label}
          </text>
        </g>
      ))}

      <g transform={`translate(${M.l}, ${M.t + PH + 38})`}>
        <Key x={0} y={0} kind="square" color="rgba(0,0,0,0.28)" label={`harmless (n=${harmless.length})`} />
        <Key x={210} y={0} kind="square" color={P.block} label={`toxin and recoded (n=${toxins.length})`} />
      </g>

      <text className="fig-sans" x={M.l} y={M.t + PH + 62} fontSize="9.5" fill={P.muted}>
        Bars show the share of each cohort in a bin, so the smaller toxin cohort stays visible.
      </text>
    </svg>
  );
}
