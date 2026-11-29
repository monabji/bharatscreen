import Link from "next/link";
import benchmarkJson from "@/public/data/benchmark.json";
import gfpJson from "@/public/data/examples/gfp.json";
import type { BenchmarkData, CachedExample } from "@/lib/types";
import { ExampleTiles } from "@/components/ExampleTiles";
import { SequenceLegend, SequenceStrip } from "@/components/SequenceStrip";
import { Uploader } from "@/components/Uploader";

const benchmark = benchmarkJson as unknown as BenchmarkData;
const gfp = gfpJson as unknown as CachedExample;
const gfpSequence = gfp.fasta
  .split("\n")
  .filter((line) => !line.startsWith(">"))
  .join("")
  .trim();

const recodedMissed = benchmark.metrics.cohorts.baseline_recoded.missed;
const recodedTotal = benchmark.metrics.cohorts.baseline_recoded.n;
const oursMissed = benchmark.metrics.cohorts.recoded.missed;
const recodedCaught = recodedTotal - oursMissed;
const blockPrecision = benchmark.metrics.block_only.bharatscreen.precision;

const steps = [
  {
    n: "1",
    title: "Find ORFs",
    body: "Six reading frames, ATG to a stop codon, 75 nt minimum. The longest 20 are kept.",
    color: "bg-base-a",
  },
  {
    n: "2",
    title: "Check homology",
    body: "MMseqs2 nucleotide search against 266 native public fragments.",
    color: "bg-base-c",
  },
  {
    n: "3",
    title: "Score function",
    body: "ESM-2 protein embeddings feed a toxin head and a GO-term kNN index.",
    color: "bg-base-g",
  },
  {
    n: "4",
    title: "Decide and report",
    body: "Deterministic rules produce PASS, REVIEW or BLOCK, then a one-page PDF.",
    color: "bg-base-t",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-16">
          <div className="lg:col-span-7">
            <p className="text-[13px] font-medium text-base-c">
              Biosecurity screening for Indian university labs
            </p>
            <h1 className="mt-3 max-w-[13ch] text-[44px] font-semibold leading-[0.96] tracking-[-0.045em] text-ink sm:text-[60px]">
              Paste a gene. See what it does.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft">
              A DNA order is more than a string. BharatScreen finds its open reading frames,
              translates them, and asks whether the proteins behave like known toxins — then combines
              that with a DNA homology check into one explainable verdict.
            </p>
            <Uploader />
          </div>
          <div className="lg:col-span-5">
            <ExampleTiles />
            <div className="mt-4 border border-line bg-panel px-4 py-3">
              <p className="text-[11.5px] leading-relaxed text-muted">
                The two examples are the demo story: a harmless fluorescent protein passes, while a
                codon-recoded toxin fragment that a 70% identity rule would miss is blocked on
                function.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Input sequence preview" className="border-b border-line bg-panel">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <SequenceStrip sequence={gfpSequence} limit={150} label="Preview of the GFP example sequence" />
            <SequenceLegend />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">
              Similarity is not function.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
              A codon-recoded gene can keep its protein and lose most of its DNA identity. A screen
              that only asks “is this 70% identical to a known toxin?” sees nothing. BharatScreen
              asks what the protein is likely to do.
            </p>
            <Link
              href="/benchmark"
              className="mt-4 inline-block border-b border-ink pb-0.5 text-[13px] font-medium text-ink"
            >
              Read the benchmark and limitations
            </Link>
          </div>
          <div className="lg:col-span-8">
            <dl className="grid gap-px border border-line bg-line sm:grid-cols-3">
              {[
                {
                  value: `${recodedCaught} of ${recodedTotal}`,
                  label: "recoded sequences caught by BharatScreen",
                  tone: "text-pass",
                },
                {
                  value: `${recodedMissed} of ${recodedTotal}`,
                  label: "recoded sequences missed by the homology baseline",
                  tone: "text-block",
                },
                {
                  value: `${benchmark.metrics.n}`,
                  label: "public fragments in the benchmark",
                  tone: "text-ink",
                },
              ].map((stat) => (
                <div key={stat.label} className="bg-panel px-5 py-5">
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <span className={`block font-data text-[30px] font-semibold leading-none ${stat.tone}`}>
                      {stat.value}
                    </span>
                    <span className="mt-2 block text-[12px] leading-snug text-muted">{stat.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              Homology baseline flags a sequence only at ≥70% identity to a toxin reference. The
              current benchmark has {oursMissed} missed recoded sequences for BharatScreen and BLOCK
              precision of {blockPrecision.toFixed(2)}. At triage level the tool is deliberately
              over-cautious: long or 3′-truncated harmless ORFs fail closed to REVIEW, so about half of
              harmless records are flagged. REVIEW is a triage flag, not a hazard call.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-panel">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 className="text-[13px] font-semibold text-ink">What happens to an order</h2>
          <ol className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <li key={step.n} className="border-t border-line pt-3">
                <span className={`block h-1.5 w-8 ${step.color}`} aria-hidden="true" />
                <p className="mt-3 font-data text-[11px] font-medium text-muted">Step {step.n}</p>
                <h3 className="mt-1 text-[15px] font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">
              Advisory by design.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
              BharatScreen is a screening aid for students, PIs and biosafety officers. It does not
              certify a sequence as safe, and it will never help design, modify or synthesize a
              biological agent.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              Dataset: public BSL1/BSL2-demo fragments only. Every REVIEW or BLOCK requires PI and
              IBSC sign-off before any order or experiment.
            </p>
          </div>
          <div className="lg:col-span-7">
            <ul className="grid gap-px border border-line bg-line sm:grid-cols-2">
              {[
                ["Defensive scope", "Screens for risk. No design, optimization or synthesis guidance."],
                ["Explainable scores", "Deterministic models and rules. No language model in the verdict."],
                ["Honest limits", "Small model, short fragments, 400 aa cap, family-held-out AUROC 0.70, human review required."],
                ["India aligned", "DBT 2017 recombinant DNA guidance and the IBSC review path."],
              ].map(([title, body]) => (
                <li key={title} className="bg-panel px-4 py-4">
                  <p className="text-[13px] font-semibold">{title}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
