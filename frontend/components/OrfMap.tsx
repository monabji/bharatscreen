import type { Orf } from "@/lib/types";

const W = 720;
const ROW_H = 26;
const BAND_GAP = 18;
const AXIS_H = 30;

function lanesFor(orfs: Orf[]): Orf[][] {
  const lanes: Orf[][] = [];
  for (const orf of [...orfs].sort((a, b) => a.start - b.start)) {
    const lane = lanes.find((items) => items.every((item) => item.end <= orf.start || item.start >= orf.end));
    if (lane) lane.push(orf);
    else lanes.push([orf]);
  }
  return lanes;
}

function tone(score?: number): string {
  if ((score ?? 0) >= 0.7) return "var(--color-block)";
  if ((score ?? 0) >= 0.3) return "var(--color-review)";
  return "var(--color-line-strong)";
}

export function OrfMap({ orfs, lengthNt }: { orfs: Orf[]; lengthNt: number }) {
  if (!orfs.length || !lengthNt) return null;

  const L = 34;
  const R = 18;
  const PW = W - L - R;
  const sx = (v: number) => L + (Math.min(v, lengthNt) / lengthNt) * PW;

  const plus = orfs.filter((orf) => orf.strand !== "-");
  const minus = orfs.filter((orf) => orf.strand === "-");
  const plusLanes = lanesFor(plus);
  const minusLanes = lanesFor(minus);

  const plusH = Math.max(1, plusLanes.length) * ROW_H;
  const minusH = Math.max(1, minusLanes.length) * ROW_H;
  const centre = plusH + 14;
  const height = centre + 14 + minusH + AXIS_H;

  const scale = PW / W;
  const labelFits = (orf: Orf) => (sx(orf.end) - sx(orf.start)) * scale > 92;

  function arrow(orf: Orf, laneIndex: number, side: "plus" | "minus") {
    const y = side === "plus" ? 8 + laneIndex * ROW_H : centre + 14 + laneIndex * ROW_H;
    const x1 = sx(orf.start);
    const x2 = sx(orf.end);
    const h = 17;
    const head = Math.min(11, Math.max(5, (x2 - x1) * 0.4));
    const points =
      orf.strand === "-"
        ? `${x2},${y} ${x1 + head},${y} ${x1},${y + h / 2} ${x1 + head},${y + h} ${x2},${y + h}`
        : `${x1},${y} ${x2 - head},${y} ${x2},${y + h / 2} ${x2 - head},${y + h} ${x1},${y + h}`;

    return (
      <g key={orf.id}>
        <polygon points={points} fill={tone(orf.toxinScore)} opacity={orf.scored ? 0.92 : 0.45} />
        {labelFits(orf) ? (
          <text
            x={(x1 + x2) / 2}
            y={y + h / 2 + 3.6}
            fontSize="10"
            fontWeight="600"
            textAnchor="middle"
            fill="var(--color-panel)"
          >
            {orf.lengthAa} aa · {(orf.toxinScore ?? 0).toFixed(2)}
          </text>
        ) : null}
      </g>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Map of ${orfs.length} open reading frames across ${lengthNt} nucleotides. ${plus.length} on the forward strand and ${minus.length} on the reverse strand. Segments are coloured by toxin-like function score.`}
    >
      <title>Open reading frames across the input sequence</title>

      {/* strand baselines */}
      <line
        x1={L}
        x2={L + PW}
        y1={centre}
        y2={centre}
        stroke="var(--color-line-strong)"
        strokeWidth="1.5"
      />

      <text x={L - 8} y={8 + 12} fontSize="10" textAnchor="end" fill="var(--color-muted)">
        +
      </text>
      <text x={L - 8} y={centre + 14 + 12} fontSize="10" textAnchor="end" fill="var(--color-muted)">
        −
      </text>

      {plusLanes.map((lane, laneIndex) => lane.map((orf) => arrow(orf, laneIndex, "plus")))}
      {minusLanes.map((lane, laneIndex) => lane.map((orf) => arrow(orf, laneIndex, "minus")))}

      {/* axis */}
      <line
        x1={L}
        x2={L + PW}
        y1={height - AXIS_H + 10}
        y2={height - AXIS_H + 10}
        stroke="var(--color-line)"
        strokeWidth="1"
      />
      {[0, lengthNt / 2, lengthNt].map((tick) => (
        <text
          key={tick}
          x={sx(tick)}
          y={height - 6}
          fontSize="10"
          textAnchor={tick === 0 ? "start" : tick === lengthNt ? "end" : "middle"}
          fill="var(--color-muted)"
        >
          {Math.round(tick).toLocaleString()} nt
        </text>
      ))}
    </svg>
  );
}
