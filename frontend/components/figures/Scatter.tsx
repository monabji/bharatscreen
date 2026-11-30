import chart from "@/public/data/chart-scatter.json";
import { P, Axes, Key, HatchDefs, lin } from "./plot";

type Point = [number, number, number];

const points = chart.points as Point[];
const harmless = points.filter((p) => p[2] === 0);
const native = points.filter((p) => p[2] === 1);
const recoded = points.filter((p) => p[2] === 2);

const W = 900;
const H = 520;
const M = { l: 92, r: 36, t: 44, b: 120 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;

const xOf = lin([0, 100], [M.l, M.l + PW]);
const yOf = lin([0, 1], [M.t + PH, M.t]);

const overlapAtOrigin = harmless.filter(([x, y]) => x < 2 && y < 0.06).length;
const restHarmless = harmless.filter(([x, y]) => !(x < 2 && y < 0.06));
const bubbleR = 9 + Math.sqrt(overlapAtOrigin) * 1.9;

export function Scatter() {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Scatter plot of ${chart.n} reference records. Horizontal axis: DNA identity to the nearest toxin reference, from 0 to 100 percent. Vertical axis: predicted toxin-like function score, from 0 to 1. ${chart.blindSpot} recoded toxins sit below 70 percent identity but above 0.70 function, in a region a DNA-only screen never looks at.`}
    >
      <title>DNA identity against predicted function</title>
      <HatchDefs id="blind-corner" color="rgba(168,36,28,0.26)" />

      {/* The region a DNA-only rule cannot enter. */}
      <rect
        x={xOf(0)}
        y={yOf(1)}
        width={xOf(70) - xOf(0)}
        height={yOf(0.7) - yOf(1)}
        fill="url(#blind-corner)"
        stroke={P.block}
        strokeWidth="1"
        strokeDasharray="5 4"
      />
      <text
        className="fig-sans"
        x={xOf(0) + 14}
        y={yOf(1) + 24}
        fontSize="13"
        fontWeight="600"
        fill={P.block}
      >
        the blind corner
      </text>
      <text className="fig-sans" x={xOf(0) + 14} y={yOf(1) + 43} fontSize="11.5" fill={P.inkSoft}>
        {chart.blindSpot} recoded toxins: unfamiliar DNA,
      </text>
      <text className="fig-sans" x={xOf(0) + 14} y={yOf(1) + 60} fontSize="11.5" fill={P.inkSoft}>
        unmistakable protein
      </text>

      <Axes
        x0={M.l}
        x1={M.l + PW}
        y0={M.t}
        y1={M.t + PH}
        xTicks={[0, 25, 50, 70, 100].map((v) => ({
          at: xOf(v),
          label: v === 70 ? "70" : String(v),
        }))}
        yTicks={[0, 0.3, 0.7, 1].map((v) => ({ at: yOf(v), label: v.toFixed(2).replace("0.", ".") }))}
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
        strokeWidth="1.2"
        strokeDasharray="6 4"
      />
      <text className="fig-serif" x={xOf(70) + 8} y={M.t + PH - 10} fontSize="12" fill={P.ink}>
        70% identity rule
      </text>

      <line
        x1={M.l}
        x2={M.l + PW}
        y1={yOf(0.7)}
        y2={yOf(0.7)}
        stroke={P.ink}
        strokeWidth="1.2"
        strokeDasharray="6 4"
      />
      <text className="fig-serif" x={M.l + 10} y={yOf(0.7) - 8} fontSize="12" fill={P.ink}>
        0.70 function rule
      </text>

      {/* One leader line to the cluster that carries the argument. */}
      <line
        x1={xOf(44)}
        y1={yOf(0.99)}
        x2={xOf(60)}
        y2={yOf(0.93)}
        stroke={P.review}
        strokeWidth="1"
      />
      <text className="fig-sans" x={xOf(20)} y={yOf(0.99) + 4} fontSize="11.5" fontWeight="600" fill={P.review}>
        recoded toxins
      </text>

      {restHarmless.map(([x, y], i) => (
        <circle key={`h-${i}`} cx={xOf(x)} cy={yOf(y)} r="2.6" fill={P.muted} opacity="0.35" />
      ))}

      <g>
        <circle
          cx={xOf(2)}
          cy={yOf(0.04)}
          r={bubbleR}
          fill={P.muted}
          fillOpacity="0.16"
          stroke={P.muted}
          strokeWidth="0.9"
        />
        <text
          className="fig-serif"
          x={xOf(2)}
          y={yOf(0.04) + 4.5}
          fontSize="12"
          textAnchor="middle"
          fill={P.ink}
        >
          {overlapAtOrigin}
        </text>
      </g>

      {native.map(([x, y], i) => (
        <circle key={`n-${i}`} cx={xOf(x)} cy={yOf(y)} r="3.6" fill={P.block} opacity="0.5" />
      ))}

      {recoded.map(([x, y], i) => (
        <circle
          key={`r-${i}`}
          cx={xOf(x)}
          cy={yOf(y)}
          r="5.4"
          fill={P.review}
          stroke={P.white}
          strokeWidth="1.5"
        />
      ))}

      <g transform={`translate(${M.l}, ${M.t + PH + 56})`}>
        <Key x={0} y={0} kind="circle" color="rgba(0,0,0,0.32)" label={`${chart.counts.harmless} harmless`} />
        <Key x={190} y={0} kind="circle" color={P.block} label={`${chart.counts.toxin_native} native toxins`} />
        <Key x={390} y={0} kind="circle" color={P.review} label={`${chart.counts.toxin_recoded} recoded toxins`} />
      </g>

      <text className="fig-sans" x={M.l} y={M.t + PH + 82} fontSize="10.5" fill={P.muted}>
        {overlapAtOrigin} harmless records share the origin, so they are drawn as one bubble with its
        count. A DNA-only rule can only read along the horizontal axis.
      </text>
    </svg>
  );
}
