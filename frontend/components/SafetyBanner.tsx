import Link from "next/link";

export function SafetyBanner() {
  return (
    <div role="note" aria-label="Safety notice" className="border-b border-line bg-panel">
      <div className="mx-auto flex max-w-6xl items-start gap-2 px-4 py-1.5 text-[11.5px] leading-snug text-ink-soft sm:px-6">
        <span aria-hidden="true" className="mt-1.5 inline-block h-2 w-2 flex-none bg-block" />
        <p>
          <span className="font-medium text-ink">Advisory only.</span> A REVIEW or BLOCK needs your PI
          and campus biosafety committee to sign off.{" "}
          <span className="text-muted">BharatScreen does not design, modify or synthesize DNA.</span>{" "}
          <Link
            href="/policy"
            className="whitespace-nowrap underline decoration-line-strong underline-offset-2 hover:text-accent"
          >
            Policy
          </Link>
        </p>
      </div>
    </div>
  );
}
