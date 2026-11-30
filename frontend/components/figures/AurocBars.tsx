import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { P, Axes, lin } from "./plot";

const data = benchmarkJson as unknown as BenchmarkData;
const m = data.metrics.model_metrics;

const rows = [
  {
    label: "Stratified cross-validation",
    value: m.auroc_cv_stratified,
    note: "random splits, same family on both sides",
    honest: false,
  },
  {
    label: "Identity-cluster cross-validation",
    value: m.auroc_cv_identity_clusters,
    note: "near-duplicates grouped before splitting",
    honest: false,
  },
  {
    label: "Family hold-out",
    value: m.auroc_cv_family_holdout,
    note: "toxin family never seen in training",
    honest: true,
  },
].filter((row) => typeof row.value === "number");

const W = 780;
const ROW_H = 54;
const H = 78 + rows.length * ROW_H;
const M = { l: 250, r: 40, t: 22 };
const PW = W - M.l - M.r;
const xOf = lin([0, 1], [M.l, M.l + PW]);

export function AurocBars() {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Area under the ROC curve under three evaluation splits: ${rows
        .map((r) => `${r.label} ${r.value.toFixed(2)}`)
        .join(", ")}. Chance is 0.50.`}
    >
      <title>How much the score depends on the split</title>

      <Axes
        x0={M.l}
        x1={M.l + PW}
        y0={M.t - 6}
        y1={M.t + rows.length * ROW_H - 18}
        xTicks={[0, 0.5, 0.7, 0.9, 1].map((v) => ({ at: xOf(v), label: v.toFixed(1) }))}
        yTicks={[]}
      />

      <line
        x1={xOf(0.5)}
        x2={xOf(0.5)}
        y1={M.t - 6}
        y2={M.t + rows.length * ROW_H - 18}
        stroke={P.ink}
        strokeWidth="1"
        strokeDasharray="5 4"
      />
      <text className="fig-serif" x={xOf(0.5) + 5} y={M.t - 12} fontSize="9.5" fill={P.muted}>
        chance, 0.50
      </text>

      {rows.map((row, i) => {
        const y = M.t + i * ROW_H;
        const color = row.honest ? P.review : P.ink;
        return (
          <g key={row.label}>
            <text className="fig-sans" x={0} y={y + 4} fontSize="10.5" fill={P.ink}>
              {row.label}
            </text>
            <text className="fig-sans" x={0} y={y + 18} fontSize="8.8" fill={P.muted}>
              {row.note}
            </text>
            <rect
              x={M.l}
              y={y - 8}
              width={PW}
              height={14}
              fill={P.wash}
              stroke={P.rule}
              strokeWidth="0.6"
            />
            <rect
              x={M.l}
              y={y - 8}
              width={Math.max(0, xOf(row.value) - M.l)}
              height={14}
              fill={color}
              opacity={row.honest ? 0.85 : 0.75}
            />
            <text
              className="fig-serif"
              x={M.l + PW + 8}
              y={y + 3}
              fontSize="12"
              fill={color}
            >
              {row.value.toFixed(2)}
            </text>
            {row.honest ? (
              <text className="fig-sans" x={M.l} y={y + 30} fontSize="8.8" fill={P.review}>
                this is the number to quote
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
