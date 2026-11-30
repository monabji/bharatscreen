import { P, Arrow } from "./plot";

const STAGES = [
  {
    n: "1",
    title: "Read all six frames",
    lines: ["DNA is read in triplets.", "Three offsets forward, three", "on the reverse strand."],
  },
  {
    n: "2",
    title: "Find the proteins",
    lines: ["A stretch that starts at ATG", "and ends at a stop codon", "becomes one candidate protein."],
  },
  {
    n: "3",
    title: "Ask what it does",
    lines: ["A protein model scores", "toxin-like function, and", "nearby folds vote on GO terms."],
  },
  {
    n: "4",
    title: "Apply fixed rules",
    lines: ["Deterministic thresholds", "combine the signals. No", "language model touches the verdict."],
  },
];

export function DnaToVerdict() {
  return (
    <svg
      viewBox="0 0 1040 250"
      role="img"
      aria-label="Four stages of a screen: read all six reading frames, find open reading frames, score predicted protein function, then apply fixed rules that produce PASS, REVIEW or BLOCK."
    >
      <title>From a DNA string to an advisory verdict</title>

      {STAGES.map((stage, index) => {
        const x = index * 265;
        const w = 232;
        return (
          <g key={stage.n} transform={`translate(${x},0)`}>
            <text className="fig-sans" x={0} y={12} fontSize="10" fill={P.muted}>
              STEP {stage.n}
            </text>
            <text className="fig-sans" x={26} y={12} fontSize="12.5" fontWeight="600" fill={P.ink}>
              {stage.title}
            </text>

            {index === 0 ? (
              <g>
                {[0, 1, 2, 3, 4, 5].map((row) => {
                  const y = 34 + row * 13;
                  const reverse = row > 2;
                  return (
                    <g key={row}>
                      <text
                        className="fig-mono"
                        x={0}
                        y={y + 7}
                        fontSize="8"
                        fill={P.muted}
                      >
                        {reverse ? "−" : "+"}
                        {(row % 3) + 1}
                      </text>
                      <line x1={26} x2={w} y1={y + 5} y2={y + 5} stroke={P.rule} strokeWidth="0.7" />
                      <rect
                        x={40 + ((index * 7 + row * 23) % 90)}
                        y={y + 1}
                        width={44 + ((row * 17) % 58)}
                        height={8}
                        fill={reverse ? P.inkSoft : P.ink}
                        opacity={0.28 + (row % 3) * 0.18}
                      />
                    </g>
                  );
                })}
                <text className="fig-serif" x={w} y={124} fontSize="10" fontStyle="italic" textAnchor="end" fill={P.inkSoft}>
                  one string, six readings
                </text>
              </g>
            ) : null}

            {index === 1 ? (
              <g>
                <line x1={0} x2={w} y1={44} y2={44} stroke={P.ruleStrong} strokeWidth="1" />
                <rect x={26} y={36} width={104} height={16} fill="none" stroke={P.ink} strokeWidth="1" />
                <rect x={150} y={36} width={54} height={16} fill="none" stroke={P.ink} strokeWidth="1" />
                <text className="fig-mono" x={30} y={47} fontSize="8.5" fill={P.ink}>
                  ATG…
                </text>
                <text className="fig-sans" x={26} y={66} fontSize="9.5" fill={P.muted}>
                  238 aa
                </text>
                <text className="fig-sans" x={150} y={66} fontSize="9.5" fill={P.muted}>
                  25 aa
                </text>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <circle
                    key={i}
                    cx={30 + i * 15}
                    cy={96}
                    r="5.5"
                    fill={P.white}
                    stroke={P.inkSoft}
                    strokeWidth="1"
                  />
                ))}
                <text className="fig-sans" x={0} y={120} fontSize="9" fill={P.muted}>
                  translated amino acids
                </text>
              </g>
            ) : null}

            {index === 2 ? (
              <g>
                <line x1={0} x2={w} y1={60} y2={60} stroke={P.ink} strokeWidth="1" />
                <line x1={0} x2={0} y1={52} y2={68} stroke={P.ink} strokeWidth="1" />
                <line x1={w} x2={w} y1={52} y2={68} stroke={P.ink} strokeWidth="1" />
                <rect x={0} y={60} width={w * 0.82} height={7} fill={P.block} opacity="0.85" />
                <text className="fig-serif" x={w * 0.41} y={58} fontSize="10" textAnchor="middle" fill={P.ink}>
                  0.82 toxin-like
                </text>
                <line x1={w * 0.3} x2={w * 0.3} y1={60} y2={90} stroke={P.ruleStrong} strokeWidth="0.8" strokeDasharray="3 2" />
                <line x1={w * 0.7} x2={w * 0.7} y1={60} y2={90} stroke={P.ruleStrong} strokeWidth="0.8" strokeDasharray="3 2" />
                <text className="fig-serif" x={0} y={104} fontSize="9" fill={P.muted}>
                  0
                </text>
                <text className="fig-serif" x={w * 0.3} y={104} fontSize="9" textAnchor="middle" fill={P.muted}>
                  0.30
                </text>
                <text className="fig-serif" x={w * 0.7} y={104} fontSize="9" textAnchor="middle" fill={P.muted}>
                  0.70
                </text>
                <text className="fig-serif" x={w} y={104} fontSize="9" textAnchor="end" fill={P.muted}>
                  1
                </text>
              </g>
            ) : null}

            {index === 3 ? (
              <g>
                {[
                  { label: "PASS", y: 34, color: P.pass, active: false },
                  { label: "REVIEW", y: 60, color: P.review, active: false },
                  { label: "BLOCK", y: 86, color: P.block, active: true },
                ].map((v) => (
                  <g key={v.label}>
                    <rect
                      x={0}
                      y={v.y}
                      width={92}
                      height={19}
                      fill={v.active ? v.color : P.white}
                      stroke={v.color}
                      strokeWidth="1"
                    />
                    <text
                      className="fig-mono"
                      x={46}
                      y={v.y + 13}
                      fontSize="9.5"
                      fontWeight="600"
                      textAnchor="middle"
                      fill={v.active ? P.white : v.color}
                    >
                      {v.label}
                    </text>
                  </g>
                ))}
                <line x1={104} x2={126} y1={45} y2={45} stroke={P.ruleStrong} strokeWidth="0.8" />
                <line x1={104} x2={126} y1={69} y2={69} stroke={P.ruleStrong} strokeWidth="0.8" />
                <line x1={104} x2={126} y1={95} y2={95} stroke={P.ruleStrong} strokeWidth="0.8" />
                <line x1={126} x2={126} y1={45} y2={95} stroke={P.ruleStrong} strokeWidth="0.8" />
                <text className="fig-sans" x={134} y={74} fontSize="9.5" fill={P.inkSoft}>
                  one
                </text>
                <text className="fig-sans" x={134} y={86} fontSize="9.5" fill={P.inkSoft}>
                  verdict
                </text>
              </g>
            ) : null}

            {stage.lines.map((line, i) => (
              <text
                key={line}
                className="fig-sans"
                x={0}
                y={150 + i * 14}
                fontSize="10.5"
                fill={P.inkSoft}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}

      {[0, 1, 2].map((i) => (
        <Arrow key={i} x1={240 + i * 265} y1={85} x2={258 + i * 265} y2={85} color={P.ruleStrong} />
      ))}
    </svg>
  );
}
