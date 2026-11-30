import Link from "next/link";

/**
 * One line of standing context above every page. It is a dateline, not a
 * banner: it addresses the reader who is about to act on a verdict.
 */
export function SafetyBanner() {
  return (
    <div role="note" aria-label="Safety notice" className="border-b border-line">
      <div className="mx-auto flex max-w-[var(--sheet-w)] items-baseline gap-2 px-0 py-1.5 text-[0.72rem] leading-snug text-muted max-[820px]:px-5">
        <span aria-hidden="true" className="mt-[0.45em] inline-block h-1.5 w-1.5 flex-none bg-block" />
        <p>
          <span className="font-semibold text-ink">Advisory only.</span> A REVIEW or BLOCK needs your
          PI and campus biosafety committee to sign off. Obex never designs, modifies or synthesizes
          DNA. <Link href="/policy" className="underline decoration-line-strong underline-offset-2 hover:text-link">Policy note</Link>
        </p>
      </div>
    </div>
  );
}
