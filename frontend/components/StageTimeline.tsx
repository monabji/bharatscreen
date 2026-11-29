const STAGES = ["QUEUED", "VALIDATING", "ORF", "SCREENING", "AGGREGATING", "REPORTING"] as const;
const LABELS: Record<string, string> = {
  QUEUED: "Queued",
  VALIDATING: "Validating input",
  ORF: "Finding ORFs",
  SCREENING: "Homology + function",
  AGGREGATING: "Aggregating verdict",
  REPORTING: "Writing PDF",
};

export function StageTimeline({
  status,
  stage,
}: {
  status: string;
  stage?: string;
}) {
  const currentIndex = Math.max(0, STAGES.indexOf((stage ?? "QUEUED") as (typeof STAGES)[number]));
  const done = status === "DONE";
  const failed = status === "FAILED";
  return (
    <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Job stages">
      {STAGES.map((item, index) => {
        const complete = done || index < currentIndex;
        const active = !done && !failed && index === currentIndex;
        const isFailed = failed && index === currentIndex;
        return (
          <li
            key={item}
            aria-current={active ? "step" : undefined}
            className="flex items-start gap-2"
          >
            <span
              aria-hidden="true"
              className={`mt-0.5 grid h-4 w-4 flex-none place-items-center border text-[9px] font-semibold ${
                isFailed
                  ? "border-block bg-block text-white"
                  : complete
                    ? "border-pass bg-pass text-white"
                    : active
                      ? "border-accent bg-accent text-white"
                      : "border-line-strong bg-panel text-muted"
              }`}
            >
              {complete ? "✓" : isFailed ? "!" : index + 1}
            </span>
            <span
              className={`text-[11.5px] leading-tight ${
                active ? "font-semibold text-ink" : complete ? "text-ink-soft" : "text-muted"
              }`}
            >
              {LABELS[item]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
