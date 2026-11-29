export function SafetyBanner() {
  return (
    <div role="note" aria-label="Safety notice" className="border-b border-line bg-panel">
      <div className="mx-auto flex max-w-6xl flex-wrap items-baseline gap-x-2.5 gap-y-1 px-4 py-2 text-[12px] leading-snug text-ink-soft sm:px-6">
        <span aria-hidden="true" className="inline-block h-2 w-2 translate-y-[1px] bg-block" />
        <span className="font-medium text-ink">Advisory only.</span>
        <span>
          Screening is not clearance; every REVIEW or BLOCK needs PI and IBSC sign-off. BharatScreen
          cannot help design, modify, or synthesize biological agents.
        </span>
      </div>
    </div>
  );
}
