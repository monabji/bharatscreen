import { P } from "./plot";

export type LadderItem = {
  label: string;
  value: number;
  display: string;
  marks?: { at: number; label: string }[];
  note?: string;
};

/**
 * A score drawn on its own axis with its decision thresholds, so a number is
 * never shown without the scale it is measured against.
 */
export function SignalLadder({ items }: { items: LadderItem[] }) {
  const ROW = 54;
  const W = 640;
  const LEFT = 200;
  const TRACK = 380;
  const height = items.length * ROW + 20;

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={items
        .map((item) => `${item.label}: ${item.display}`)
        .join(". ")}
    >
      <title>Scores against their thresholds</title>

      {items.map((item, index) => {
        const y = 18 + index * ROW;
        const clamped = Math.max(0, Math.min(1, item.value));
        return (
          <g key={item.label}>
            <text className="fig-sans" x={0} y={y} fontSize="10" fill={P.ink}>
              {item.label}
            </text>
            {item.note ? (
              <text className="fig-sans" x={0} y={y + 13} fontSize="8.5" fill={P.muted}>
                {item.note}
              </text>
            ) : null}

            <rect x={LEFT} y={y - 5} width={TRACK} height={7} fill={P.wash} stroke={P.rule} strokeWidth="0.6" />

            {(item.marks ?? []).map((mark) => (
              <g key={mark.label}>
                <line
                  x1={LEFT + mark.at * TRACK}
                  x2={LEFT + mark.at * TRACK}
                  y1={y - 9}
                  y2={y + 9}
                  stroke={P.ruleStrong}
                  strokeWidth="0.8"
                  strokeDasharray="3 2"
                />
                <text
                  className="fig-serif"
                  x={LEFT + mark.at * TRACK}
                  y={y + 20}
                  fontSize="8.5"
                  textAnchor="middle"
                  fill={P.faint}
                >
                  {mark.label}
                </text>
              </g>
            ))}

            <rect
              x={LEFT}
              y={y - 5}
              width={Math.max(1, clamped * TRACK)}
              height={7}
              fill={clamped >= 0.7 ? P.block : clamped >= 0.3 ? P.review : P.ink}
              opacity="0.85"
            />
            <circle
              cx={LEFT + clamped * TRACK}
              cy={y - 1.5}
              r="3.2"
              fill={P.white}
              stroke={clamped >= 0.7 ? P.block : clamped >= 0.3 ? P.review : P.ink}
              strokeWidth="1.4"
            />
            <text className="fig-serif" x={LEFT + TRACK + 12} y={y + 4} fontSize="12" fill={P.ink}>
              {item.display}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
