import Link from "next/link";
import type { SampleSequence } from "@/lib/types";
import { VerdictWord } from "./VerdictBadge";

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
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line-strong pb-1.5">
        <h2 id="samples-heading" className="text-[0.82rem] font-semibold text-ink">
          Two saved runs of this pipeline
        </h2>
        <span className="text-[0.72rem] text-muted">public, non-hazardous fragments</span>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">
            Sample sequences with their stored verdict, toxin function score and DNA identity to the
            nearest toxin reference.
          </caption>
          <thead>
            <tr>
              <th scope="col">Fragment</th>
              <th scope="col" className="num">
                Toxin score
              </th>
              <th scope="col" className="num">
                DNA match
              </th>
              <th scope="col">Verdict</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {samples.map((sample) => {
              const active = activeSlug === sample.slug;
              return (
                <tr key={sample.slug}>
                  <th scope="row" className="font-normal">
                    <span className="block text-[0.86rem] font-semibold text-ink">
                      {sample.title}
                    </span>
                    <span className="mt-0.5 block font-mono text-[0.7rem] text-muted">
                      {sample.accession} · {sample.lengthNt.toLocaleString()} nt
                    </span>
                  </th>
                  <td className="num">{sample.toxinScore.toFixed(2)}</td>
                  <td className="num">{sample.maxToxinPct.toFixed(1)}%</td>
                  <td>
                    <VerdictWord verdict={sample.verdict} />
                  </td>
                  <td className="whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onLoad(sample)}
                      className="textlink mr-3"
                    >
                      {active ? "Reload" : "Load"}
                    </button>
                    <Link href={sample.reportHref} className="textlink">
                      Report
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[0.75rem] leading-relaxed text-muted">
        Loading a sample fills the box above so you can run it live. The saved report opens without
        the API, with the same evidence and a stored PDF.
      </p>
    </section>
  );
}
