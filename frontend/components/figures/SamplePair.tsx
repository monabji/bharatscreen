import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import type { CachedExample } from "@/lib/types";
import { P } from "./plot";

const gfp = gfpJson as unknown as CachedExample;
const recoded = recodedJson as unknown as CachedExample;

const BASE_COLOR: Record<string, string> = {
  A: P.baseA,
  C: P.baseC,
  G: P.baseG,
  T: P.baseT,
};

const W = 900;
const COL = 396;
const TRACK = 250;

function strip(fasta: string) {
  return fasta
    .replace(/^>.*$/gm, "")
    .replace(/[^ACGTUacgtu]/g, "")
    .slice(0, 240)
    .toUpperCase();
}

function Specimen({
  x,
  data,
  headline,
  reason,
}: {
  x: number;
  data: CachedExample;
  headline: string;
  reason: string;
}) {
  const result = data.result;
  const tone =
    result.verdict === "PASS" ? P.pass : result.verdict === "REVIEW" ? P.review : P.block;
  const bases = strip(data.fasta);
  const step = COL / bases.length;

  const rows = [
    {
      label: "DNA identity to a toxin",
      value: result.homology.maxToxinPctId / 100,
      display: `${result.homology.maxToxinPctId.toFixed(1)}%`,
    },
    {
      label: "toxin-like function",
      value: result.function.toxinScore,
      display: result.function.toxinScore.toFixed(2),
    },
  ];

  return (
    <g transform={`translate(${x},0)`}>
      <text className="fig-mono" x={0} y={12} fontSize="9" fill={P.muted}>
        {data.accession} · {result.input?.lengthNt ?? 0} nt
      </text>
      <text className="fig-sans" x={0} y={30} fontSize="11.5" fontWeight="600" fill={P.ink}>
        {headline}
      </text>

      <text
        className="fig-mono"
        x={COL}
        y={12}
        fontSize="10"
        fontWeight="600"
        textAnchor="end"
        fill={tone}
      >
        {result.verdict}
      </text>

      {bases.split("").map((base, i) => (
        <rect
          key={i}
          x={i * step}
          y={40}
          width={Math.max(0.6, step - 0.4)}
          height={9}
          fill={BASE_COLOR[base] ?? P.rule}
          opacity="0.8"
        />
      ))}

      {rows.map((row, i) => {
        const y = 78 + i * 34;
        return (
          <g key={row.label}>
            <text className="fig-sans" x={0} y={y} fontSize="9" fill={P.muted}>
              {row.label}
            </text>
            <rect x={0} y={y + 6} width={TRACK} height={6} fill={P.wash} stroke={P.rule} strokeWidth="0.5" />
            <rect
              x={0}
              y={y + 6}
              width={Math.max(1, row.value * TRACK)}
              height={6}
              fill={i === 0 ? P.inkSoft : tone}
              opacity="0.85"
            />
            <text className="fig-serif" x={TRACK + 10} y={y + 12} fontSize="11" fill={P.ink}>
              {row.display}
            </text>
          </g>
        );
      })}

      <text className="fig-sans" x={0} y={168} fontSize="9" fill={P.inkSoft}>
        {reason}
      </text>
    </g>
  );
}

export function SamplePair() {
  return (
    <svg
      viewBox={`0 0 ${W} 190`}
      role="img"
      aria-label="Two real runs side by side. Green fluorescent protein has no DNA match to a toxin and scores 0.05 for function, so it passes. A recoded phospholipase is 63.3 percent identical at the DNA level, below the 70 percent rule, yet its protein scores 0.99 and it blocks."
    >
      <title>Same screen, two fragments</title>

      <Specimen
        x={0}
        data={gfp}
        headline="Green fluorescent protein"
        reason="Nothing matched a toxin reference. Every segment scored under 0.10."
      />
      <line x1={COL + 54} x2={COL + 54} y1={0} y2={168} stroke={P.rule} strokeWidth="0.8" />
      <Specimen
        x={COL + 108}
        data={recoded}
        headline="A recoded phospholipase"
        reason="Under the 70% rule at the DNA level, but the protein is unmistakable."
      />
    </svg>
  );
}
