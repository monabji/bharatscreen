import failClosed from "@/public/data/chart-failclosed.json";
import { P } from "./plot";

const scorable = failClosed.scorable;
const unscorable = failClosed.unscorable;

const W = 820;
const BAR = 664;
const LEFT = 150;

function Row({
  y,
  label,
  n,
  flagged,
  note,
  pct,
}: {
  y: number;
  label: string;
  n: number;
  flagged: number;
  note: string;
  pct: number;
}) {
  return (
    <g>
      <text className="fig-sans" x={0} y={y + 4} fontSize="10.5" fill={P.ink}>
        {label}
      </text>
      <text className="fig-sans" x={0} y={y + 18} fontSize="9" fill={P.muted}>
        {note}
      </text>
      <rect x={LEFT} y={y - 8} width={BAR} height={16} fill={P.wash} stroke={P.rule} strokeWidth="0.7" />
      <rect
        x={LEFT}
        y={y - 8}
        width={(flagged / n) * BAR}
        height={16}
        fill={P.review}
        opacity="0.85"
      />
      <text className="fig-serif" x={LEFT + BAR + 10} y={y + 4} fontSize="11.5" fill={P.ink}>
        {(pct * 100).toFixed(1)}%
      </text>
      <text className="fig-sans" x={LEFT + 6} y={y + 4} fontSize="9.5" fill={flagged / n > 0.5 ? P.white : P.inkSoft}>
        {flagged} of {n} flagged
      </text>
    </g>
  );
}

export function FailClosed() {
  return (
    <svg
      viewBox={`0 0 ${W} 210`}
      role="img"
      aria-label={`Of ${failClosed.harmless} harmless records, ${scorable.n} could be scored end to end and ${scorable.flagged} were flagged, a ${(scorable.fpr * 100).toFixed(1)} percent false-positive rate. ${unscorable.n} could not be scored at all and every one was flagged, which is why the overall rate is ${(failClosed.triageFpr * 100).toFixed(1)} percent.`}
    >
      <title>Where the false alarms come from</title>

      <Row
        y={34}
        label="Scored end to end"
        n={scorable.n}
        flagged={scorable.flagged}
        pct={scorable.fpr}
        note="an open reading frame was found and every segment was scored"
      />
      <Row
        y={94}
        label="Could not be scored"
        n={unscorable.n}
        flagged={unscorable.flagged}
        pct={unscorable.fpr}
        note="too short, truncated before a stop codon, or over the 400 aa cap"
      />

      <line x1={0} x2={W} y1={140} y2={140} stroke={P.rule} strokeWidth="0.8" />

      <text className="fig-serif" x={0} y={162} fontSize="11" fill={P.ink}>
        The headline {(failClosed.triageFpr * 100).toFixed(1)}% is mostly policy, not model error.
      </text>
      <text className="fig-sans" x={0} y={180} fontSize="9.5" fill={P.muted}>
        An unscored fragment is never allowed to PASS, because a false REVIEW costs an analyst two
        minutes and a false PASS can let a hazard through.
      </text>
      <text className="fig-sans" x={0} y={194} fontSize="9.5" fill={P.muted}>
        On records the pipeline could actually read, the false-positive rate is{" "}
        {(scorable.fpr * 100).toFixed(1)}%.
      </text>
    </svg>
  );
}
