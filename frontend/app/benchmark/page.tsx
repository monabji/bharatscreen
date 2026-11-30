import Link from "next/link";
import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { BenchmarkTable } from "@/components/BenchmarkTable";
import { FailClosedChart } from "@/components/FailClosedChart";
import { ToxinScatter } from "@/components/ToxinScatter";

const data = benchmarkJson as unknown as BenchmarkData;
const m = data.metrics;

const baselineFnr = m.homology_baseline.fnr;
const oursFnr = m.bharatscreen.fnr;
const recoded = m.cohorts.baseline_recoded;
const oursRecoded = m.cohorts.recoded;
const blockPrecision = m.block_only.bharatscreen.precision;
const blockRecall = m.block_only.bharatscreen.recall;

function ConfusionMatrix({
  title,
  note,
  confusion,
}: {
  title: string;
  note: string;
  confusion: { tp: number; fp: number; fn: number; tn: number; precision: number; recall: number };
}) {
  return (
    <div className="border border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <p className="mt-0.5 text-[11px] text-muted">{note}</p>
      </div>
      <div className="grid grid-cols-[88px_1fr_1fr] gap-px bg-line text-[11px]">
        <div className="bg-panel" />
        <div className="bg-panel px-3 py-2 text-center font-medium text-muted">Flagged</div>
        <div className="bg-panel px-3 py-2 text-center font-medium text-muted">Passed</div>
        <div className="bg-panel px-3 py-3 font-medium text-muted">Toxin / recoded</div>
        <div className="bg-pass-soft px-3 py-3 text-center">
          <span className="block font-data text-[19px] font-semibold text-pass">{confusion.tp}</span>
          <span className="text-[10px] text-muted">true positive</span>
        </div>
        <div className="bg-block-soft px-3 py-3 text-center">
          <span className="block font-data text-[19px] font-semibold text-block">{confusion.fn}</span>
          <span className="text-[10px] text-muted">false negative</span>
        </div>
        <div className="bg-panel px-3 py-3 font-medium text-muted">Non-toxin</div>
        <div className="bg-review-soft px-3 py-3 text-center">
          <span className="block font-data text-[19px] font-semibold text-review">{confusion.fp}</span>
          <span className="text-[10px] text-muted">false positive</span>
        </div>
        <div className="bg-pass-soft px-3 py-3 text-center">
          <span className="block font-data text-[19px] font-semibold text-pass">{confusion.tn}</span>
          <span className="text-[10px] text-muted">true negative</span>
        </div>
      </div>
      <div className="flex justify-between border-t border-line px-4 py-2 font-data text-[10.5px] text-muted">
        <span>triage precision {confusion.precision.toFixed(2)}</span>
        <span>toxin recall {confusion.recall.toFixed(2)}</span>
      </div>
    </div>
  );
}

export default function BenchmarkPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="text-[13px] font-medium text-base-c">Benchmark of {m.n} public sequences</p>
      <h1 className="mt-2 max-w-3xl text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[44px]">
        A 70% DNA rule missed {recoded.missed} of {recoded.n} recoded toxins. BharatScreen missed{" "}
        {oursRecoded.missed === 0 ? "none" : oursRecoded.missed}.
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
        Every reference record ran through the same ORF, homology, function and aggregation code that
        serves a live upload. Native toxins are scored leave-one-out; the recoded sequences sit
        outside the homology database entirely.
      </p>

      <dl className="mt-7 grid gap-px border border-line bg-line sm:grid-cols-4">
        {[
          {
            value: `${(baselineFnr * 100).toFixed(1)}%`,
            label: "of toxin records missed by a 70% DNA rule",
            tone: "text-block",
          },
          {
            value: `${(oursFnr * 100).toFixed(1)}%`,
            label: "of toxin records missed by BharatScreen",
            tone: "text-pass",
          },
          {
            value: `${recoded.missed} of ${recoded.n}`,
            label: "recoded toxins a 70% DNA rule missed",
            tone: "text-block",
          },
          {
            value: `${Math.round(blockPrecision * 100)} in 100`,
            label: "BLOCK calls that were real toxins (recall " + blockRecall.toFixed(2) + ")",
            tone: "text-ink",
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-panel px-4 py-4">
            <dt className="sr-only">{stat.label}</dt>
            <dd>
              <span className={`block font-data text-[28px] font-semibold leading-none ${stat.tone}`}>
                {stat.value}
              </span>
              <span className="mt-2 block text-[11.5px] leading-snug text-muted">{stat.label}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 max-w-3xl border-l-4 border-review bg-panel px-4 py-3 text-[12.5px] leading-relaxed text-ink-soft">
        <p className="font-semibold text-ink">What this does and does not show</p>
        <p className="mt-1">
          The 20 recoded sequences reuse a protein family the model has already seen. This measures
          DNA-level evasion — not the discovery of an unknown toxin family. Family-held-out AUROC is
          0.70, and the tool sends many harmless sequences to REVIEW on purpose rather than risk a
          false PASS.
        </p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <h2 className="text-[20px] font-semibold tracking-[-0.01em]">
            Where the homology baseline misses matches
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
            Each recoded sequence encodes the same protein as its reference, but has 62–66% DNA
            identity to it. The 70% rule passes 13 of these 20 sequences. BharatScreen also scores
            predicted protein function.
          </p>
          <div className="mt-5">
            <ToxinScatter />
          </div>
          <p className="mt-4 border-l-4 border-review bg-panel px-3 py-2 text-[11.5px] leading-relaxed text-ink-soft">
            <strong className="text-ink">Read this carefully.</strong> Analysts can still see
            significant homology matches below 70% identity. The baseline applies a policy
            threshold. It does not mean BLAST found no match.
          </p>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <ConfusionMatrix
            title="Homology baseline"
            note="REVIEW and BLOCK count as flagged. Thresholds: 70% and 95% identity."
            confusion={m.homology_baseline}
          />
          <ConfusionMatrix
            title="BharatScreen"
            note="Combines function, GO, and homology scores. An unscored ORF raises the result to REVIEW."
            confusion={m.bharatscreen}
          />
        </section>
      </div>

      <section className="mt-10">
        <FailClosedChart />
      </section>

      <section className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[20px] font-semibold tracking-[-0.01em]">
            {data.caseStudies.length} toxins a DNA-only screen passed
          </h2>
          <span className="font-data text-[10.5px] text-muted">
            showing 6 of {data.caseStudies.length}; toxin score ≥ 0.70 and identity &lt; 70%
          </span>
        </div>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {data.caseStudies.slice(0, 6).map((row) => (
            <li key={row.seq_id} className="border border-line bg-panel">
              <div className="h-1.5 bg-block" aria-hidden="true" />
              <div className="px-4 py-3">
                <p className="font-data text-[11px] text-muted">{row.seq_id}</p>
                <p className="mt-1 text-[13px] font-semibold">{row.accession}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <dt className="text-muted">Homology</dt>
                    <dd className="font-data font-semibold text-block">
                      {row.homology_max_pct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Toxin score</dt>
                    <dd className="font-data font-semibold text-pass">{row.toxin_score.toFixed(2)}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  Homology result: {row.blast_verdict}. BharatScreen result:{" "}
                  <strong className="text-ink">{row.our_verdict}</strong>.
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Every row</h2>
          <div className="flex gap-3 text-[11.5px]">
            <a href="/data/benchmark.csv" className="border-b border-ink font-medium text-ink" download>
              Download CSV
            </a>
            <a
              href="/data/benchmark.homology_false_negatives.csv"
              className="border-b border-line-strong text-muted"
              download
            >
              Homology false negatives
            </a>
            <a href="/data/benchmark.json" className="border-b border-line-strong text-muted" download>
              JSON
            </a>
          </div>
        </div>
        <div className="mt-3">
          <BenchmarkTable rows={data.rows} />
        </div>
      </section>

      <section className="mt-12 grid gap-8 border-t border-line pt-8 lg:grid-cols-2">
        <div>
          <h2 className="text-[15px] font-semibold">Methodology</h2>
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">{data.methodology}</p>
          <p className="mt-2 font-data text-[10.5px] text-muted">
            hash {m.benchmark_sha256.slice(0, 24)}, dataset {data.versions.dataset}, model{" "}
            {data.versions.model}, pipeline {data.versions.pipeline}
          </p>
        </div>
        <div>
          <h2 className="text-[15px] font-semibold">Limitations</h2>
          <ul className="mt-2 space-y-1.5">
            {data.limitations.map((item) => (
              <li key={item} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 flex-none bg-base-g" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
            The model is advisory. A PI and IBSC must review every REVIEW or BLOCK.{" "}
            <Link href="/policy" className="border-b border-ink text-ink">
              Read the policy note
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
