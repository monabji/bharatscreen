import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { P } from "./plot";

const data = benchmarkJson as unknown as BenchmarkData;

type Matrix = {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number;
  recall: number;
};

function Panel({ x, title, note, m }: { x: number; title: string; note: string; m: Matrix }) {
  const max = Math.max(m.tp, m.fp, m.fn, m.tn);
  const opacity = (n: number) => 0.08 + 0.4 * Math.sqrt(n / max);
  const cellW = 118;
  const cellH = 46;

  const rows = [
    { label: "toxin", a: m.tp, b: m.fn, bLabel: "missed", tone: P.block },
    { label: "non-toxin", a: m.tn, b: m.fp, bLabel: "false alarm", tone: P.review },
  ];

  return (
    <g transform={`translate(${x},0)`}>
      <text className="fig-sans" x={0} y={10} fontSize="11.5" fontWeight="600" fill={P.ink}>
        {title}
      </text>
      <text className="fig-sans" x={0} y={25} fontSize="8.8" fill={P.muted}>
        {note}
      </text>

      <text className="fig-serif" x={216} y={47} fontSize="9.5" fontStyle="italic" textAnchor="end" fill={P.muted}>
        flagged
      </text>
      <text className="fig-serif" x={344} y={47} fontSize="9.5" fontStyle="italic" textAnchor="end" fill={P.muted}>
        passed
      </text>

      {rows.map((row, index) => {
        const y = 54 + index * (cellH + 6);
        return (
          <g key={row.label}>
            <text className="fig-sans" x={0} y={y + 18} fontSize="9.5" fill={P.muted}>
              {row.label}
            </text>
            <text className="fig-sans" x={0} y={y + 31} fontSize="8.5" fill={P.faint}>
              n={row.a + row.b}
            </text>

            <rect x={104} y={y} width={cellW} height={cellH} fill={P.ruleStrong} opacity={opacity(row.a)} />
            <rect x={104} y={y} width={cellW} height={cellH} fill="none" stroke={P.rule} strokeWidth="0.7" />
            <text
              className="fig-sans"
              x={104 + cellW / 2}
              y={y + 29}
              fontSize="19"
              fontWeight="600"
              textAnchor="middle"
              fill={P.ink}
            >
              {row.a}
            </text>

            <rect x={228} y={y} width={cellW} height={cellH} fill={row.tone} opacity={opacity(row.b)} />
            <rect x={228} y={y} width={cellW} height={cellH} fill="none" stroke={P.rule} strokeWidth="0.7" />
            <text
              className="fig-sans"
              x={228 + cellW / 2}
              y={y + 27}
              fontSize="19"
              fontWeight="600"
              textAnchor="middle"
              fill={P.ink}
            >
              {row.b}
            </text>
            <text
              className="fig-sans"
              x={228 + cellW / 2}
              y={y + 40}
              fontSize="8.5"
              textAnchor="middle"
              fill={row.tone}
            >
              {row.bLabel}
            </text>
          </g>
        );
      })}

      <text className="fig-sans" x={0} y={54 + 2 * (cellH + 6) + 22} fontSize="9.5" fill={P.inkSoft}>
        precision {(m.precision * 100).toFixed(0)}% · recall {(m.recall * 100).toFixed(0)}%
      </text>
    </g>
  );
}

export function ConfusionPair() {
  return (
    <svg
      viewBox="0 0 880 236"
      role="img"
      aria-label="Two confusion matrices. The DNA-only baseline flags 45 toxins, misses 29 and raises 4 false alarms. Obex flags all 74 toxins, misses none and flags 114 harmless records, most of which could not be scored at all."
    >
      <title>What each approach catches, and what it costs</title>
      <Panel x={0} title="70% DNA identity rule" note="baseline, 70% and 95% thresholds" m={data.metrics.homology_baseline} />
      <Panel x={450} title="Obex" note="function, GO and homology, fail-closed" m={data.metrics.obex} />
      <line x1={430} x2={430} y1={0} y2={206} stroke={P.rule} strokeWidth="0.8" />
    </svg>
  );
}
