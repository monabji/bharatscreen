import { P, Arrow } from "./plot";

/**
 * The rule tree, drawn as the actual control flow. BLOCK is reachable from any
 * branch; a gap in coverage can only ever pull the result up to REVIEW.
 */
export function VerdictRules() {
  return (
    <svg
      viewBox="0 0 900 300"
      role="img"
      aria-label="Decision tree. Four signals feed a deterministic rule step. A toxin score of 0.70 or more, or 95 percent DNA identity, produces BLOCK regardless of coverage. A signal between 0.30 and 0.70, or any unscored open reading frame, produces REVIEW. With no signal and full coverage the result is PASS."
    >
      <title>How the verdict is decided</title>

      {[
        { y: 34, label: "Toxin-like function", value: "0.82", width: 0.82, color: P.block },
        { y: 84, label: "GO danger (capped 0.60)", value: "0.55", width: 0.55, color: P.review },
        { y: 134, label: "DNA identity to toxin", value: "63%", width: 0.63, color: P.inkSoft },
        { y: 184, label: "Coverage of ORFs", value: "5 of 5", width: 1, color: P.pass },
      ].map((signal) => (
        <g key={signal.label}>
          <text className="fig-sans" x={0} y={signal.y} fontSize="10.5" fill={P.ink}>
            {signal.label}
          </text>
          <rect x={0} y={signal.y + 6} width={190} height={7} fill={P.wash} stroke={P.rule} strokeWidth="0.6" />
          <rect x={0} y={signal.y + 6} width={190 * signal.width} height={7} fill={signal.color} opacity="0.85" />
          <text className="fig-mono" x={198} y={signal.y + 13} fontSize="9.5" fill={P.inkSoft}>
            {signal.value}
          </text>
        </g>
      ))}

      <text className="fig-sans" x={0} y={222} fontSize="10" fill={P.muted}>
        signals are computed separately
      </text>

      {[40, 90, 140, 190].map((y) => (
        <line key={y} x1={225} x2={258} y1={y} y2={y} stroke={P.rule} strokeWidth="0.9" />
      ))}
      <line x1={258} x2={258} y1={40} y2={190} stroke={P.rule} strokeWidth="0.9" />
      <Arrow x1={258} y1={115} x2={300} y2={115} color={P.inkSoft} />

      <rect x={300} y={78} width={186} height={74} fill={P.white} stroke={P.ink} strokeWidth="1" />
      <text className="fig-sans" x={312} y={101} fontSize="11" fontWeight="600" fill={P.ink}>
        Fixed rules
      </text>
      <text className="fig-sans" x={312} y={118} fontSize="9.5" fill={P.muted}>
        thresholds, not model output
      </text>
      <text className="fig-sans" x={312} y={132} fontSize="9.5" fill={P.muted}>
        same input, same verdict
      </text>
      <text className="fig-sans" x={312} y={146} fontSize="9.5" fill={P.muted}>
        no language model
      </text>

      <Arrow x1={486} y1={95} x2={610} y2={52} color={P.block} />
      <Arrow x1={486} y1={115} x2={610} y2={140} color={P.review} />
      <Arrow x1={486} y1={135} x2={610} y2={228} color={P.pass} />

      <g>
        <rect x={610} y={30} width={290} height={48} fill={P.white} stroke={P.block} strokeWidth="1.2" />
        <text className="fig-mono" x={622} y={48} fontSize="10.5" fontWeight="600" fill={P.block}>
          BLOCK
        </text>
        <text className="fig-sans" x={622} y={64} fontSize="9.5" fill={P.inkSoft}>
          toxin ≥ 0.70, or ≥ 95% DNA identity
        </text>
      </g>

      <g>
        <rect x={610} y={116} width={290} height={48} fill={P.white} stroke={P.review} strokeWidth="1.2" />
        <text className="fig-mono" x={622} y={134} fontSize="10.5" fontWeight="600" fill={P.review}>
          REVIEW
        </text>
        <text className="fig-sans" x={622} y={150} fontSize="9.5" fill={P.inkSoft}>
          any 0.30–0.70 signal, or any gap in coverage
        </text>
      </g>

      <g>
        <rect x={610} y={204} width={290} height={48} fill={P.white} stroke={P.pass} strokeWidth="1.2" />
        <text className="fig-mono" x={622} y={222} fontSize="10.5" fontWeight="600" fill={P.pass}>
          PASS
        </text>
        <text className="fig-sans" x={622} y={238} fontSize="9.5" fill={P.inkSoft}>
          no signal, and every ORF was scored
        </text>
      </g>

      <text className="fig-sans" x={610} y={272} fontSize="9.5" fill={P.muted}>
        BLOCK outranks everything, including a gap in coverage.
      </text>
      <text className="fig-sans" x={610} y={286} fontSize="9.5" fill={P.muted}>
        A gap alone can never produce PASS.
      </text>
    </svg>
  );
}
