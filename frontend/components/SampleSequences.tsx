import Link from "next/link";
import type { SampleSequence } from "@/lib/types";
import { VerdictBadge } from "./VerdictBadge";

function scoreTone(score: number): string {
  if (score >= 0.7) return "bg-block";
  if (score >= 0.3) return "bg-review";
  return "bg-pass";
}

export function SampleSequences({
  samples,
  activeSlug,
  onLoad,
}: {
  samples: SampleSequence[];
  activeSlug: string | null;
  onLoad: (sample: SampleSequence) => void;
}) {
  return (
    <section id="samples" aria-labelledby="samples-heading" className="mt-8 scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="samples-heading" className="text-[18px] font-semibold tracking-[-0.01em]">
            Try a sample sequence
          </h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            Public, non-hazardous fragments. Load one into the tool, or open the saved report to see
            the full evidence and visuals.
          </p>
        </div>
        <span className="font-data text-[10px] text-muted">Real runs of this pipeline</span>
      </div>

      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {samples.map((sample) => {
          const active = activeSlug === sample.slug;
          return (
            <li
              key={sample.slug}
              className={`border bg-panel ${active ? "border-accent" : "border-line"}`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="font-data text-[10px] uppercase tracking-[0.08em] text-muted">
                  {active ? "Loaded in the tool" : "Sample"}
                </span>
                <VerdictBadge verdict={sample.verdict} size="sm" showDetail={false} />
              </div>

              <div className="px-4 py-3.5">
                <h3 className="text-[14.5px] font-semibold leading-snug text-ink">{sample.title}</h3>
                <p className="mt-0.5 font-data text-[10.5px] text-muted">
                  {sample.accession} · {sample.lengthNt.toLocaleString()} nt
                </p>
                <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">{sample.note}</p>

                <div className="mt-3">
                  <div className="flex items-baseline justify-between gap-2 text-[10.5px]">
                    <span className="text-muted">Toxin-like function</span>
                    <span className="font-data font-semibold text-ink">
                      {sample.toxinScore.toFixed(2)}
                    </span>
                  </div>
                  <div
                    className="mt-1 h-1.5 w-full bg-paper"
                    role="img"
                    aria-label={`Toxin-like function score ${sample.toxinScore.toFixed(2)} out of 1`}
                  >
                    <div
                      className={`h-full ${scoreTone(sample.toxinScore)}`}
                      style={{ width: `${Math.max(2, sample.toxinScore * 100)}%` }}
                    />
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-2.5 text-[10.5px]">
                  <div>
                    <dt className="text-muted">DNA match to toxin</dt>
                    <dd className="font-data font-semibold text-ink">
                      {sample.maxToxinPct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Risk score</dt>
                    <dd className="font-data font-semibold text-ink">
                      {sample.riskScore.toFixed(2)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLoad(sample)}
                    className="inline-flex min-h-10 items-center border border-line-strong bg-paper px-3 py-2 text-[12px] font-medium text-ink hover:border-ink"
                  >
                    {active ? "Reload into screen" : "Load into screen"}
                  </button>
                  <Link
                    href={sample.reportHref}
                    className="inline-flex min-h-10 items-center bg-ink px-3 py-2 text-[12px] font-semibold text-white hover:bg-accent"
                  >
                    Open saved report →
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
