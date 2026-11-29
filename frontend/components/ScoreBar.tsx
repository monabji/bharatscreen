export function ScoreBar({
  label,
  value,
  detail,
  thresholds = true,
}: {
  label: string;
  value: number;
  detail?: string;
  thresholds?: boolean;
}) {
  const safe = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const tone = safe >= 0.7 ? "bg-block" : safe >= 0.3 ? "bg-review" : "bg-pass";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-ink">{label}</span>
        <span className="font-data text-[13px] font-semibold tabular-nums">{safe.toFixed(2)}</span>
      </div>
      <div
        className="relative mt-1.5 h-2.5 w-full border border-line bg-panel"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={Number(safe.toFixed(2))}
        aria-valuetext={`${safe.toFixed(2)} out of 1`}
      >
        <div className={`h-full ${tone}`} style={{ width: `${safe * 100}%` }} />
        {thresholds ? (
          <>
            <span
              aria-hidden="true"
              className="absolute -top-1 bottom-[-4px] left-[30%] border-l border-dashed border-line-strong"
            />
            <span
              aria-hidden="true"
              className="absolute -top-1 bottom-[-4px] left-[70%] border-l border-dashed border-line-strong"
            />
          </>
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{detail ?? "0 = none"}</span>
        {thresholds ? <span className="font-data">review 0.30, block 0.70</span> : null}
      </div>
    </div>
  );
}
