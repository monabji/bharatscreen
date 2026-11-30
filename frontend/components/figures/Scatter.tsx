import chart from "@/public/data/chart-scatter.json";
import { P, Axes, Key, HatchDefs, lin } from "./plot";

type Point = [number, number, number];

const points = chart.points as Point[];
const harmless = points.filter((p) => p[2] === 0);
const native = points.filter((p) => p[2] === 1);
const recoded = points.filter((p) => p[2] === 2);

const W = 900;
const H = 430;
const M = { l: 74, r: 150, t: 26, b: 74 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;

const xOf = lin([0, 100], [M.l, M.l + PW]);
const yOf = lin([0, 1], [M.t + PH, M.t]);

const overlapAtOrigin = harmless.filter(([x, y]) => x < 2 && y < 0.06).length;
const restHarmless = harmless.filter(([x, y]) => !(x < 2 && y < 0.06));

const X = [
  { value: 0, label: "0" },
  { value: 25, label: "25" },
  { value: 50, label: "50" },
  { value: 70, label: "70" },
  { value: 100, label: "100" },
];

const Y = [
  { value: 0, label: "0" },
  { value: 0.3, label: "0.30" },
  { value: 0.7, label: "0.70" },
  { value: 1, label: "1.0" },
];

export function Scatter() {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Scatter plot of ${chart.n} reference records. Horizontal axis: DNA identity to the nearest toxin reference, from 0 to 100 percent. Vertical axis: predicted toxin-like function score, from 0 to 1. ${chart.blindSpot} recoded toxins sit below 70 percent identity but above 0.70 function, in a region a DNA-only screen never looks at.`}
    >
      <title>DNA identity against predicted function</title>
      <HatchDefs id="blind-corner" color="rgba(168,36,28,0.32)" />

      {/* The region a DNA-only rule cannot enter. */}
      <rect
        x={xOf(0)}
        y={yOf(1)}
        width={xOf(70) - xOf(0)}
        height={yOf(0.7) - yOf(1)}
        fill="url(#blind-corner)"
        stroke={P.block}
        strokeWidth="0.8"
        strokeDasharray="4 3"
      />
      <text className="fig-sans" x={xOf(0) + 10} y={yOf(1) + 18} fontSize="10.5" fontWeight="600" fill={P.block}>
        the blind corner
      </text>
      <text className="fig-sans" x={xOf(0) + 10} y={yOf(1) + 33} fontSize="9.5" fill={P.inkSoft}>
        {chart.blindSpot} recoded toxins: unfamiliar DNA,
      </text>
      <text className="fig-sans" x={xOf(0) + 10} y={yOf(1) + 47} fontSize="9.5" fill={P.inkSoft}>
        toxin-like protein
      </text>

      <Axes
        x0={M.l}
        x1={M.l + PW}
        y0={M.t}
        y1={M.t + PH}
        xTicks={X.map((t) => ({ at: xOf(t.value), label: t.label }))}
        yTicks={Y.map((t) => ({ at: yOf(t.value), label: t.label }))}
        xTitle="DNA identity to the nearest toxin reference (%)"
        yTitle="toxin-like function score"
        gridY
      />

      {/* Thresholds, labelled on the plot itself. */}
      <line
        x1={xOf(70)}
        x2={xOf(70)}
        y1={M.t}
        y2={M.t + PH}
        stroke={P.ink}
        strokeWidth="1"
        strokeDasharray="5 4"
      />
      <text className="fig-serif" x={xOf(70) + 6} y={M.t + PH - 8} fontSize="10" fill={P.ink}>
        70% identity
      </text>

      <line
        x1={M.l}
        x2={M.l + PW}
        y1={yOf(0.7)}
        y2={yOf(0.7)}
        stroke={P.ink}
        strokeWidth="1"
        strokeDasharray="5 4"
      />
      <text className="fig-serif" x={M.l + 8} y={yOf(0.7) - 6} fontSize="10" fill={P.ink}>
        0.70 function
      </text>

      {restHarmless.map(([x, y], i) => (
        <circle key={`h-${i}`} cx={xOf(x)} cy={yOf(y)} r="2.2" fill={P.muted} opacity="0.34" />
      ))}

      <g>
        <circle
          cx={xOf(1.6)}
          cy={yOf(0.05)}
          r="15"
          fill={P.muted}
          fillOpacity="0.18"
          stroke={P.muted}
          strokeWidth="0.8"
        />
        <text
          className="fig-serif"
          x={xOf(1.6)}
          y={yOf(0.05) + 4}
          fontSize="10.5"
          textAnchor="middle"
          fill={P.ink}
        >
          {overlapAtOrigin}
        </text>
      </g>

      {native.map(([x, y], i) => (
        <circle key={`n-${i}`} cx={xOf(x)} cy={yOf(y)} r="3" fill={P.block} opacity="0.55" />
      ))}

      {recoded.map(([x, y], i) => (
        <circle
          key={`r-${i}`}
          cx={xOf(x)}
          cy={yOf(y)}
          r="4.2"
          fill={P.review}
          stroke={P.white}
          strokeWidth="1.4"
        />
      ))}

      {/* Legend, set as a caption key rather than a boxed panel. */}
      <g transform={`translate(${M.l + PW + 22}, ${M.t + 6})`}>
        <Key x={0} y={0} kind="circle" color="rgba(0,0,0,0.34)" label={`${chart.counts.harmless} harmless`} />
        <Key x={0} y={24} kind="circle" color={P.block} label={`${chart.counts.toxin_native} native toxins`} />
        <Key x={0} y={48} kind="circle" color={P.review} label={`${chart.counts.toxin_recoded} recoded toxins`} />
        <text className="fig-sans" x={0} y={78} fontSize="9.5" fill={P.muted}>
          one mark per record
        </text>
        <text className="fig-sans" x={0} y={104} fontSize="9.5" fill={P.muted}>
          {overlapAtOrigin} harmless records sit
        </text>
        <text className="fig-sans" x={0} y={117} fontSize="9.5" fill={P.muted}>
          on top of each other at the
        </text>
        <text className="fig-sans" x={0} y={130} fontSize="9.5" fill={P.muted}>
          origin, so they are counted.
        </text>
        <line x1={0} x2={92} y1={152} y2={152} stroke={P.rule} strokeWidth="0.8" />
        <text className="fig-sans" x={0} y={168} fontSize="9.5" fill={P.muted}>
          a DNA-only rule can
        </text>
        <text className="fig-sans" x={0} y={181} fontSize="9.5" fill={P.muted}>
          only read rightwards
        </text>
        <text className="fig-sans" x={0} y={194} fontSize="9.5" fill={P.muted}>
          along the horizontal axis
        </text>
      </g>
    </svg>
  );
}
