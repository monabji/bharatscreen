import Link from "next/link";
import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import type { CachedExample, SampleSequence } from "@/lib/types";
import { Uploader } from "@/components/Uploader";

const gfp = gfpJson as unknown as CachedExample;
const recoded = recodedJson as unknown as CachedExample;

const samples: SampleSequence[] = [
  {
    slug: gfp.slug,
    title: "Harmless fluorescent protein",
    note: "A jellyfish protein with no toxin signal and no toxin match. The screen returns PASS.",
    accession: gfp.accession,
    lengthNt: gfp.result.input?.lengthNt ?? 0,
    verdict: gfp.result.verdict,
    toxinScore: gfp.result.function.toxinScore,
    maxToxinPct: gfp.result.homology.maxToxinPctId,
    riskScore: gfp.result.riskScore,
    fasta: gfp.fasta,
    reportHref: `/report?example=${gfp.slug}`,
  },
  {
    slug: recoded.slug,
    title: "Same protein, recoded DNA",
    note: "A toxin protein rewritten in different DNA. A 70% DNA-identity check passes it; the function score does not.",
    accession: recoded.accession,
    lengthNt: recoded.result.input?.lengthNt ?? 0,
    verdict: recoded.result.verdict,
    toxinScore: recoded.result.function.toxinScore,
    maxToxinPct: recoded.result.homology.maxToxinPctId,
    riskScore: recoded.result.riskScore,
    fasta: recoded.fasta,
    reportHref: `/report?example=${recoded.slug}`,
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-6 lg:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-[13px] font-medium text-base-c">Biosecurity screening for Indian university labs</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[44px]">
            Screen a DNA order.
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">
            Paste a FASTA sequence. Obex translates it, scores the proteins it could build,
            and returns an advisory PASS, REVIEW or BLOCK report with the evidence behind it.
          </p>
        </div>
        <Link
          href="/about"
          className="border-b border-ink pb-0.5 text-[12.5px] font-medium text-ink hover:text-accent"
        >
          How scoring works →
        </Link>
      </div>

      <div className="mt-6">
        <Uploader samples={samples} />
      </div>
    </div>
  );
}
