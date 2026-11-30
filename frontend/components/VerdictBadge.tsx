import type { Verdict } from "@/lib/types";

const config = {
  PASS: {
    detail: "No strong hazard signal found",
    tone: "v-pass",
    square: "bg-v-pass",
  },
  REVIEW: {
    detail: "Human review required",
    tone: "v-review",
    square: "bg-v-review",
  },
  BLOCK: {
    detail: "PI and IBSC sign-off required",
    tone: "v-block",
    square: "bg-v-block",
  },
} as const;

/**
 * The verdict is set as type, not as a badge: a filled square, the word in a
 * mono face, and a short line saying who has to act. Colour is never the only
 * signal.
 */
export function VerdictBadge({
  verdict,
  size = "md",
  showDetail = true,
}: {
  verdict: Verdict;
  size?: "sm" | "md" | "lg";
  showDetail?: boolean;
  animate?: boolean;
}) {
  const item = config[verdict];
  const word =
    size === "lg" ? "text-[1.65rem]" : size === "sm" ? "text-[0.72rem]" : "text-[0.95rem]";
  return (
    <div role="status" aria-label={`Verdict ${verdict}. ${item.detail}.`}>
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none ${item.square}`} />
        <span className={`font-mono font-semibold tracking-[0.1em] ${word} ${item.tone}`}>
          {verdict}
        </span>
      </div>
      {showDetail ? (
        <p className="mt-1 pl-[1.15rem] text-[0.78rem] leading-snug text-muted">{item.detail}</p>
      ) : null}
    </div>
  );
}

export function VerdictWord({ verdict }: { verdict: Verdict }) {
  const tone =
    verdict === "PASS" ? "v-pass" : verdict === "REVIEW" ? "v-review" : "v-block";
  return <span className={`font-mono text-[0.8rem] font-semibold ${tone}`}>{verdict}</span>;
}
