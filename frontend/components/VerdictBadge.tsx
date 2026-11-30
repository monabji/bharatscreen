import type { Verdict } from "@/lib/types";

const config = {
  PASS: {
    title: "PASS",
    detail: "No strong hazard signal found",
    box: "border-pass bg-pass-soft text-pass",
    solid: "bg-pass text-white",
  },
  REVIEW: {
    title: "REVIEW",
    detail: "Human review required",
    box: "border-review bg-review-soft text-review",
    solid: "bg-review text-white",
  },
  BLOCK: {
    title: "BLOCK",
    detail: "PI and IBSC sign-off required",
    box: "border-block bg-block-soft text-block",
    solid: "bg-block text-white",
  },
} as const;

function Icon({ verdict }: { verdict: Verdict }) {
  if (verdict === "PASS") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.2">
        <path d="M4 12.5 9.2 18 20 6.5" strokeLinecap="square" />
      </svg>
    );
  }
  if (verdict === "REVIEW") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.1">
      <path d="M7.6 3h8.8L21 7.6v8.8L16.4 21H7.6L3 16.4V7.6Z" />
      <path d="M7 12h10" strokeLinecap="square" />
    </svg>
  );
}

export function VerdictBadge({
  verdict,
  size = "md",
  animate = false,
  showDetail = true,
}: {
  verdict: Verdict;
  size?: "sm" | "md" | "lg";
  animate?: boolean;
  showDetail?: boolean;
}) {
  const item = config[verdict];
  const padding = size === "lg" ? "px-5 py-3.5" : size === "sm" ? "px-2 py-1" : "px-3 py-2";
  const text = size === "lg" ? "text-2xl" : size === "sm" ? "text-[11px]" : "text-sm";
  return (
    <div
      className={`inline-flex items-center gap-3 border-2 ${item.box} ${padding} ${
        animate ? "verdict-stamp" : ""
      }`}
      style={animate ? { transform: "rotate(-1.2deg)" } : undefined}
      role="status"
      aria-label={`Verdict ${item.title}. ${item.detail}.`}
    >
      <Icon verdict={verdict} />
      <span className="flex flex-col leading-tight">
        <span className={`font-data font-semibold tracking-[0.08em] ${text}`}>{item.title}</span>
        {showDetail ? (
          <span className="text-[11px] font-medium opacity-80">{item.detail}</span>
        ) : null}
      </span>
    </div>
  );
}

export function VerdictDot({ verdict }: { verdict: Verdict }) {
  const color =
    verdict === "PASS" ? "bg-pass" : verdict === "REVIEW" ? "bg-review" : "bg-block";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`h-2 w-2 ${color}`} />
      <span className="font-data text-[11px] font-medium">{verdict}</span>
    </span>
  );
}
