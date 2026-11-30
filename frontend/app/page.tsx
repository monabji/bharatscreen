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
    note: "A toxin protein rewritten in different DNA. A 70% DNA-identity check passes it. The function score does not.",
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
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">Biosecurity screening for Indian university labs</p>
        <h1>Screen a DNA order.</h1>
        <p className="deck">
          Paste a FASTA sequence. Get an advisory PASS, REVIEW or BLOCK with the evidence behind it,
          in under three minutes.
        </p>
      </header>

      <div className="fit" id="screen">
        <Uploader samples={samples} />
      </div>

      <p className="small mt-5">
        First time here? <Link href="/about">How the verdict is decided</Link>, explained with
        figures. The evidence behind the thresholds is in <Link href="/benchmark">the benchmark</Link>
        , and the scope and sign-off path are in <Link href="/policy">the policy note</Link>.
      </p>
    </article>
  );
}
