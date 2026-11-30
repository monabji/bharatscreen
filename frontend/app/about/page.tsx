import type { Metadata } from "next";
import Link from "next/link";
import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { RecodingCompare } from "@/components/RecodingCompare";

const benchmark = benchmarkJson as unknown as BenchmarkData;

const recodedMissed = benchmark.metrics.cohorts.baseline_recoded.missed;
const recodedTotal = benchmark.metrics.cohorts.baseline_recoded.n;
const oursMissed = benchmark.metrics.cohorts.recoded.missed;
const baselineFnr = benchmark.metrics.homology_baseline.fnr;
const oursFnr = benchmark.metrics.obex.fnr;

const steps = [
  {
    n: "1",
    title: "Read the sequence",
    body: "Every reading frame is translated, so nothing hiding on the reverse strand is skipped.",
    tech: "Six frames · ATG to stop · 75 nt minimum",
    color: "bg-base-a",
  },
  {
    n: "2",
    title: "Compare with known DNA",
    body: "The sequence is matched against public, non-hazardous reference fragments.",
    tech: "MMseqs2 nucleotide search · 266 references",
    color: "bg-base-c",
  },
  {
    n: "3",
    title: "Ask what the protein does",
    body: "A small protein model scores toxin-like function and the likely enzyme family.",
    tech: "ESM-2 35M int8 · toxin head · GO neighbours",
    color: "bg-base-g",
  },
  {
    n: "4",
    title: "Decide, then hand over",
    body: "Fixed rules give PASS, REVIEW or BLOCK and a one-page PDF for sign-off.",
    tech: "Deterministic · no language model in the verdict",
    color: "bg-base-t",
  },
];

const users = [
  {
    who: "Student",
    line: "I ordered a gene for my project. I would rather find out now than in an inquiry.",
  },
  {
    who: "PI",
    line: "I need a record I can read in two minutes and either sign or send back.",
  },
  {
    who: "Biosafety officer",
    line: "I need a first pass over the orders that reach my desk, not another PDF to chase.",
  },
];

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Why Obex scores protein function instead of only DNA identity, how a screen runs, and what the benchmark does and does not show.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-3xl">
        <p className="text-[13px] font-medium text-base-c">Why function, not just identity</p>
        <h1 className="mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[48px]">
          Same protein. Different DNA.
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
          Obex is a function-level biosecurity screen for academic DNA orders. A DNA order is a
          purchase order. Any student with a lab account can order a synthetic
          gene. What arrives is a string of DNA; the question that matters is what protein it
          builds. A similarity lookup answers a different question —{" "}
          <em>does this DNA look like something we already hold?</em> — and a recoded sequence can
          change the letters without changing the protein.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/"
            className="bg-ink px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent"
          >
            Screen a sequence →
          </Link>
          <Link
            href="/benchmark"
            className="border border-line-strong px-4 py-2.5 text-[13px] font-medium text-ink hover:border-ink"
          >
            Read the benchmark
          </Link>
        </div>
      </div>

      <section aria-labelledby="benchmark-snapshot" className="mt-12">
        <h2 id="benchmark-snapshot" className="text-[24px] font-semibold tracking-[-0.02em]">
          What that difference costs a DNA-only screen.
        </h2>
        <div className="mt-5 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-[14px] leading-relaxed text-ink-soft">
              The benchmark set combines toxin, recoded and harmless records from public databases.
              The 20 recoded toxins reuse a protein family the model has seen, so the test measures
              DNA-level evasion, not discovery of a new toxin family.
            </p>
            <Link
              href="/benchmark"
              className="mt-4 inline-block border-b border-ink pb-0.5 text-[13px] font-medium text-ink"
            >
              Read the benchmark and its limits
            </Link>
          </div>
          <div className="lg:col-span-7">
            <div className="border border-line bg-panel">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">
                  Recoded toxin detection: a 70% DNA-identity rule compared with Obex
                </caption>
                <thead>
                  <tr className="border-b border-line text-[11px] text-muted">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      In our {benchmark.metrics.n}-sequence test set
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      70% DNA rule
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      Obex
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-line">
                    <th scope="row" className="px-4 py-3.5 text-[13px] font-medium">
                      Recoded toxins missed
                      <span className="mt-0.5 block text-[11px] font-normal text-muted">
                        Same protein, different DNA
                      </span>
                    </th>
                    <td className="px-3 py-3.5 text-right font-data text-[24px] font-semibold leading-none text-block">
                      {recodedMissed} / {recodedTotal}
                    </td>
                    <td className="px-4 py-3.5 text-right font-data text-[24px] font-semibold leading-none text-pass">
                      {oursMissed} / {recodedTotal}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row" className="px-4 py-3.5 text-[13px] font-medium">
                      Toxin records missed
                      <span className="mt-0.5 block text-[11px] font-normal text-muted">
                        False-negative rate, all cohorts
                      </span>
                    </th>
                    <td className="px-3 py-3.5 text-right font-data text-[24px] font-semibold leading-none text-block">
                      {(baselineFnr * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-data text-[24px] font-semibold leading-none text-pass">
                      {(oursFnr * 100).toFixed(1)}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              Public, non-hazardous fragments only. In exchange, Obex sends many harmless
              sequences to REVIEW rather than risk a false PASS. REVIEW is a request for triage, not
              a hazard call.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="recoding-heading" className="mt-14">
        <div className="max-w-2xl">
          <h2 id="recoding-heading" className="text-[24px] font-semibold tracking-[-0.02em]">
            A recoded pair, base by base.
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
            Codon recoding rewrites a gene using different DNA letters for the same amino acids.
            The sequence becomes unfamiliar to a lookup; the protein does not change at all. This
            is the first record of the recoded cohort against the fragment it was derived from.
          </p>
        </div>
        <div className="mt-6">
          <RecodingCompare />
        </div>
      </section>

      <section aria-labelledby="screen-run-heading" className="mt-14 border-y border-line bg-panel">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <h2 id="screen-run-heading" className="text-[13px] font-semibold text-ink">
            How a screen runs
          </h2>
          <ol className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <li key={step.n} className="border-t border-line pt-3">
                <span className={`block h-1.5 w-8 ${step.color}`} aria-hidden="true" />
                <p className="mt-3 font-data text-[11px] font-medium text-muted">Step {step.n}</p>
                <h3 className="mt-1 text-[15px] font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{step.body}</p>
                <p className="mt-2 font-data text-[10px] leading-relaxed text-muted">{step.tech}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="users-heading" className="mt-14">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="users-heading" className="text-[24px] font-semibold tracking-[-0.02em]">
              Built for the people who order DNA.
            </h2>
            <ul className="mt-5 space-y-4">
              {users.map((user) => (
                <li key={user.who} className="border-l-2 border-base-c pl-3">
                  <p className="font-data text-[10.5px] uppercase tracking-[0.08em] text-muted">
                    {user.who}
                  </p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-soft">
                    &ldquo;{user.line}&rdquo;
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[12.5px] leading-relaxed text-muted">
              Obex is a screening aid. It does not certify a sequence as safe or provide
              instructions to design, modify or synthesize a biological agent. A PI and the
              Institutional Biosafety Committee must review every REVIEW or BLOCK.
            </p>
          </div>
          <div className="lg:col-span-7">
            <ul className="grid gap-px border border-line bg-line sm:grid-cols-2">
              {[
                [
                  "Defensive scope",
                  "Screens for risk. No design, optimization or synthesis guidance.",
                ],
                [
                  "Explainable scores",
                  "Deterministic models and rules. No language model in the verdict.",
                ],
                [
                  "Stated limits",
                  "Proteins over 400 aa cannot be scored. Family-held-out AUROC is 0.70, so a genuinely novel toxin family can be missed.",
                ],
                [
                  "India aligned",
                  "DBT 2017 recombinant DNA guidance and the campus IBSC review path.",
                ],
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

      <div className="mt-14 border-t border-line pt-6">
        <Link
          href="/"
          className="inline-block bg-ink px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-accent"
        >
          Screen a DNA sequence →
        </Link>
      </div>
    </div>
  );
}
