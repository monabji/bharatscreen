const BASE_COLORS: Record<string, string> = {
  A: "text-base-a",
  C: "text-base-c",
  G: "text-base-g",
  T: "text-base-t",
  U: "text-base-t",
};

export function SequenceStrip({
  sequence,
  limit = 120,
  label,
}: {
  sequence: string;
  limit?: number;
  label?: string;
}) {
  const shown = sequence.slice(0, limit).toUpperCase();
  return (
    <div>
      <p
        className="font-data break-all text-[11px] leading-6 tracking-[0.14em]"
        aria-label={label ?? "DNA sequence preview"}
      >
        {shown.split("").map((base, index) => (
          <span key={`${base}-${index}`} className={BASE_COLORS[base] ?? "text-muted"}>
            {base}
            {index > 0 && index % 10 === 9 ? " " : ""}
          </span>
        ))}
        {sequence.length > limit ? <span className="text-muted"> …</span> : null}
      </p>
    </div>
  );
}

export function SequenceLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-data text-[10px] text-muted">
      {(
        [
          ["A", "bg-base-a"],
          ["C", "bg-base-c"],
          ["G", "bg-base-g"],
          ["T", "bg-base-t"],
        ] as const
      ).map(([base, color]) => (
        <span key={base} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`h-1.5 w-1.5 ${color}`} />
          {base}
        </span>
      ))}
    </div>
  );
}
