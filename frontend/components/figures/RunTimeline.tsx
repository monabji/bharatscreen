import { P } from "./plot";

const STAGES = [
  { key: "QUEUED", label: "Queued" },
  { key: "VALIDATING", label: "Input checked" },
  { key: "ORF", label: "ORFs found" },
  { key: "SCREENING", label: "Homology and function" },
  { key: "AGGREGATING", label: "Verdict" },
  { key: "REPORTING", label: "PDF" },
];

export function RunTimeline({ status, stage }: { status: string; stage?: string }) {
  const index = Math.max(
    0,
    STAGES.findIndex((item) => item.key === (stage ?? "QUEUED")),
  );
  const done = status === "DONE";
  const failed = status === "FAILED";

  const W = 760;
  const GAP = (W - 40) / (STAGES.length - 1);

  return (
    <svg
      viewBox={`0 0 ${W} 96`}
      role="img"
      aria-label={`Screening pipeline. ${
        done ? "All stages complete." : `Currently at the ${STAGES[index].label} stage.`
      }`}
    >
      <title>Screening stages</title>

      <line x1={20} x2={W - 20} y1={30} y2={30} stroke={P.rule} strokeWidth="1.5" />
      <line
        x1={20}
        x2={20 + GAP * (done ? STAGES.length - 1 : index)}
        y1={30}
        y2={30}
        stroke={P.ink}
        strokeWidth="1.5"
      />

      {STAGES.map((item, i) => {
        const x = 20 + i * GAP;
        const complete = done || i < index;
        const active = !done && !failed && i === index;
        const isFailed = failed && i === index;
        return (
          <g key={item.key}>
            {complete ? (
              <circle cx={x} cy={30} r="4.5" fill={P.ink} />
            ) : active ? (
              <g>
                <circle cx={x} cy={30} r="5.5" fill={P.white} stroke={P.link} strokeWidth="2" />
                <circle cx={x} cy={30} r="2" fill={P.link} />
              </g>
            ) : isFailed ? (
              <g>
                <rect x={x - 4.5} y={25.5} width="9" height="9" fill={P.block} />
              </g>
            ) : (
              <circle cx={x} cy={30} r="4.5" fill={P.white} stroke={P.ruleStrong} strokeWidth="1" />
            )}
            <text
              className="fig-sans"
              x={x}
              y={54}
              fontSize="9"
              textAnchor="middle"
              fill={active ? P.ink : complete ? P.inkSoft : P.muted}
              fontWeight={active ? 600 : 400}
            >
              {item.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
