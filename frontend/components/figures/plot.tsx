/**
 * Small plotting toolkit.
 *
 * These are deliberately plain SVG primitives rather than a chart library:
 * outward ticks, hairline axes, serif labels and hatched "unknown" regions,
 * in the manner of a figure typeset with PGFPlots. Every figure in the site
 * is built from them, so the whole document reads as one set of plates.
 */

export const P = {
  ink: "#1c1c1c",
  inkSoft: "rgba(28, 28, 28, 0.7)",
  muted: "rgba(0, 0, 0, 0.5)",
  faint: "rgba(0, 0, 0, 0.38)",
  rule: "rgba(0, 0, 0, 0.13)",
  ruleStrong: "rgba(0, 0, 0, 0.38)",
  pass: "#0f6b3d",
  review: "#8a5300",
  block: "#a8241c",
  link: "#004276",
  wash: "#f4f4f2",
  white: "#ffffff",
  baseA: "#1d7a4f",
  baseC: "#24479a",
  baseG: "#8a5a00",
  baseT: "#ad2c1f",
} as const;

export function lin(
  domain: [number, number],
  range: [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0);
}

export type Tick = { at: number; label: string };

/** Axes with outward ticks, drawn the way a scientific plate does it. */
export function Axes({
  x0,
  x1,
  y0,
  y1,
  xTicks,
  yTicks,
  xTitle,
  yTitle,
  gridX = false,
  gridY = false,
  tick = 4,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  xTicks: Tick[];
  yTicks: Tick[];
  xTitle?: string;
  yTitle?: string;
  gridX?: boolean;
  gridY?: boolean;
  tick?: number;
}) {
  return (
    <g>
      {gridY
        ? yTicks.map((t) => (
            <line
              key={`gy-${t.at}`}
              x1={x0}
              x2={x1}
              y1={t.at}
              y2={t.at}
              stroke={P.rule}
              strokeWidth="0.6"
              strokeDasharray="2 3"
            />
          ))
        : null}
      {gridX
        ? xTicks.map((t) => (
            <line
              key={`gx-${t.at}`}
              x1={t.at}
              x2={t.at}
              y1={y0}
              y2={y1}
              stroke={P.rule}
              strokeWidth="0.6"
              strokeDasharray="2 3"
            />
          ))
        : null}

      <line x1={x0} x2={x1} y1={y1} y2={y1} stroke={P.ink} strokeWidth="1" />
      <line x1={x0} x2={x0} y1={y0} y2={y1} stroke={P.ink} strokeWidth="1" />

      {xTicks.map((t) => (
        <g key={`tx-${t.at}`}>
          <line x1={t.at} x2={t.at} y1={y1} y2={y1 + tick} stroke={P.ink} strokeWidth="1" />
          <text
            className="fig-serif"
            x={t.at}
            y={y1 + tick + 12}
            fontSize="11"
            textAnchor="middle"
            fill={P.muted}
          >
            {t.label}
          </text>
        </g>
      ))}

      {yTicks.map((t) => (
        <g key={`ty-${t.at}`}>
          <line x1={x0 - tick} x2={x0} y1={t.at} y2={t.at} stroke={P.ink} strokeWidth="1" />
          <text
            className="fig-serif"
            x={x0 - tick - 5}
            y={t.at + 3.8}
            fontSize="11"
            textAnchor="end"
            fill={P.muted}
          >
            {t.label}
          </text>
        </g>
      ))}

      {xTitle ? (
        <text
          className="fig-serif"
          x={(x0 + x1) / 2}
          y={y1 + tick + 30}
          fontSize="12"
          fontStyle="italic"
          textAnchor="middle"
          fill={P.inkSoft}
        >
          {xTitle}
        </text>
      ) : null}

      {yTitle ? (
        <text
          className="fig-serif"
          x={x0 - 44}
          y={(y0 + y1) / 2}
          fontSize="12"
          fontStyle="italic"
          textAnchor="middle"
          fill={P.inkSoft}
          transform={`rotate(-90 ${x0 - 44} ${(y0 + y1) / 2})`}
        >
          {yTitle}
        </text>
      ) : null}
    </g>
  );
}

/** Diagonal hatching marks territory the screen cannot decide. */
export function HatchDefs({ id, color = "rgba(0,0,0,0.22)" }: { id: string; color?: string }) {
  return (
    <defs>
      <pattern
        id={id}
        width="5"
        height="5"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" y2="5" stroke={color} strokeWidth="0.9" />
      </pattern>
    </defs>
  );
}

function arrowHead(x: number, y: number, angle: number, size = 5, color: string = P.ink) {
  const a1 = angle + Math.PI - 0.42;
  const a2 = angle + Math.PI + 0.42;
  return (
    <polygon
      points={`${x},${y} ${x + Math.cos(a1) * size},${y + Math.sin(a1) * size} ${
        x + Math.cos(a2) * size
      },${y + Math.sin(a2) * size}`}
      fill={color}
    />
  );
}

/** A leader line with a solid head, drawn without SVG marker ids. */
export function Arrow({
  x1,
  y1,
  x2,
  y2,
  color = P.ink,
  dashed = false,
  width = 1,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  dashed?: boolean;
  width?: number;
}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2 - Math.cos(angle) * 4}
        y2={y2 - Math.sin(angle) * 4}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      {arrowHead(x2, y2, angle, 5, color)}
    </g>
  );
}

/** A measured bracket under a span, as in a sequenced construct map. */
export function Span({
  x1,
  x2,
  y,
  label,
  color = P.muted,
  height = 4,
}: {
  x1: number;
  x2: number;
  y: number;
  label?: string;
  color?: string;
  height?: number;
}) {
  return (
    <g>
      <path
        d={`M${x1},${y - height} L${x1},${y} L${x2},${y} L${x2},${y - height}`}
        fill="none"
        stroke={color}
        strokeWidth="1"
      />
      {label ? (
        <text
          className="fig-serif"
          x={(x1 + x2) / 2}
          y={y + 12}
          fontSize="10.5"
          textAnchor="middle"
          fill={color}
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

/** A small key glyph: square, circle or dash, plus a label. */
export function Key({
  x,
  y,
  kind = "square",
  color,
  label,
  muted = false,
}: {
  x: number;
  y: number;
  kind?: "square" | "circle" | "dash" | "hatch";
  color: string;
  label: string;
  muted?: boolean;
}) {
  return (
    <g>
      {kind === "square" ? (
        <rect x={x} y={y - 4} width="8" height="8" fill={color} />
      ) : null}
      {kind === "circle" ? <circle cx={x + 4} cy={y} r="4" fill={color} /> : null}
      {kind === "dash" ? (
        <line x1={x} x2={x + 12} y1={y} y2={y} stroke={color} strokeWidth="1.5" strokeDasharray="4 3" />
      ) : null}
      {kind === "hatch" ? (
        <rect x={x} y={y - 4} width="9" height="8" fill={`url(#${color})`} stroke={P.rule} />
      ) : null}
      <text
        className="fig-sans"
        x={x + (kind === "dash" ? 18 : 14)}
        y={y + 3.5}
        fontSize="10.5"
        fill={muted ? P.muted : P.inkSoft}
      >
        {label}
      </text>
    </g>
  );
}
