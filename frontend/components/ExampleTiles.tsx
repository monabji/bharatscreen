import Link from "next/link";
import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import type { CachedExample } from "@/lib/types";
import { VerdictBadge } from "./VerdictBadge";

const examples = [gfpJson, recodedJson] as unknown as CachedExample[];

export function ExampleTiles() {
  return (
    <section aria-labelledby="examples-heading" className="border border-line bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="examples-heading" className="text-[13px] font-semibold text-ink">
          Two worked examples
        </h2>
        <span className="font-data text-[10px] text-muted">precomputed, no API needed</span>
      </div>
      <ul>
        {examples.map((example) => {
          const result = example.result;
          const topOrf = result.orfs[0];
          return (
            <li
              key={example.slug}
              className="border-b border-line last:border-b-0"
            >
              <Link
                href={`/report?example=${example.slug}`}
                className="group block px-4 py-4 transition-colors hover:bg-paper"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] font-semibold leading-snug text-ink">
                      {example.slug === "gfp" ? "Safe fluorescent protein" : "Recoded toxin fragment"}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {example.accession}, {topOrf ? `${topOrf.lengthAa} aa ORF` : "no ORF"},{" "}
                      {result.input?.lengthNt?.toLocaleString() ?? "—"} nt
                    </p>
                  </div>
                  <VerdictBadge verdict={result.verdict} size="sm" showDetail={false} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-[11px]">
                  <div>
                    <dt className="text-muted">Toxin score</dt>
                    <dd className="font-data font-semibold text-ink">
                      {result.function.toxinScore.toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Toxin homology</dt>
                    <dd className="font-data font-semibold text-ink">
                      {result.homology.maxToxinPctId.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Risk score</dt>
                    <dd className="font-data font-semibold text-ink">
                      {result.riskScore.toFixed(2)}
                    </dd>
                  </div>
                </dl>
                <span className="mt-3 inline-block text-[11.5px] font-medium text-accent">
                  Open the cached report
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="px-4 py-3 text-[11px] leading-relaxed text-muted">
        Cached results render instantly from static JSON and are labelled as cached. Open one and
        choose “Run live” to send the same sequence through the pipeline.
      </p>
    </section>
  );
}
