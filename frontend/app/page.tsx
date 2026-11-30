import Link from "next/link";
import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import type { CachedExample, SampleSequence } from "@/lib/types";
import { Uploader } from "@/components/Uploader";
import { Figure } from "@/components/figures/Figure";
import { DnaToVerdict } from "@/components/figures/DnaToVerdict";
import { SamplePair } from "@/components/figures/SamplePair";
import { VerdictRules } from "@/components/figures/VerdictRules";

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
          A DNA sequence is a set of instructions for a protein. Obex reads those instructions, asks
          what protein would be built, and returns an advisory PASS, REVIEW or BLOCK with the
          evidence behind it.
        </p>
        <dl className="byline">
          <div>
            <b>What you get</b>
            One page: the protein segments, the scores, a plain-language reason and a PDF your PI or
            biosafety officer can sign.
          </div>
          <div>
            <b>How long</b>
            Under three minutes for a 2 kb sequence. Most runs finish well inside one.
          </div>
          <div>
            <b>What it is not</b>
            A safety certificate. Every REVIEW or BLOCK still needs Institutional Biosafety
            Committee review.
          </div>
        </dl>
      </header>

      <div className="fit" id="screen">
        <Uploader samples={samples} />
      </div>

      <p className="lede mt-8">
        Screening usually means asking whether a DNA string resembles a sequence someone already
        holds. That is cheap and it works, until the gene is rewritten in different letters. A{" "}
        <span className="note">
          <b>Reading frame</b>
          DNA is read three letters at a time. Start one letter later and every subsequent triplet
          changes, so the same string describes a different protein. The screen checks all six
          possibilities: three starting positions on each strand.
        </span>
        recoded gene can look unfamiliar letter by letter while still building the same molecule,
        which is the gap this tool is built to close.
      </p>

      <Figure
        number={1}
        className="wide"
        frame="rule"
        caption="A screen, from sequence to verdict, read left to right. The biology and the computation are the same operation at every step: find what the DNA would build, then decide what that thing does. Nothing here writes DNA or suggests how to change it."
      >
        <DnaToVerdict />
      </Figure>

      <h2>Two fragments, two readings</h2>

      <p>
        Both records below went through the same code, on the same thresholds, and both reports are
        saved and reproducible. The first is a fluorescent protein from a jellyfish. The second is a
        phospholipase rewritten so that its DNA no longer resembles the reference it came from.
      </p>

      <p>
        A rule that looks only at DNA identity stops at the second record: 63% is below any sane
        similarity threshold, so it passes. The protein, however, is unchanged, and the function
        score reads it immediately.
      </p>

      <Figure
        number={2}
        className="wide"
        frame="rule"
        caption={
          <>
            Two real runs of this pipeline. The colour strip under each name is the first stretch of
            actual sequence, one letter per pixel. The recoded phospholipase is{" "}
            <b>63.3% identical</b> to its reference at the DNA level, which a 70% rule passes, and{" "}
            <b>0.99</b> for toxin-like function, which no threshold passes.
          </>
        }
      >
        <SamplePair />
      </Figure>

      <h2>Three words, and what each one asks you to do</h2>

      <p>
        The verdict is not a probability that something is dangerous. It is a routing decision with
        a fixed meaning, and the rules that produce it are readable in full below. Decimal thresholds
        sit on a 0 to 1 scale; where two rules disagree, the more cautious one wins.
      </p>

      <Figure
        number={3}
        className="fit"
        frame="rule"
        caption="The rule step. Signal values feed fixed thresholds; a gap in coverage can pull a result up to REVIEW but never down. BLOCK outranks everything, including a pipeline that could not finish."
      >
        <VerdictRules />
      </Figure>

      <p>
        A <strong>PASS</strong> says the model and the reference set found no strong signal. It does
        not certify the sequence. A <strong>REVIEW</strong> says a person has to look, either because
        something scored in the middle band or because part of the run could not be scored at all. A{" "}
        <strong>BLOCK</strong> says do not order until a PI and the campus committee have seen it.
        None of the three is permission.
      </p>

      <h2>Where to go next</h2>

      <ul className="no-list">
        <li>
          <Link href="/about">How it works</Link> explains the six reading frames, why the genetic
          code is redundant, and what the function model actually looks at.
        </li>
        <li>
          <Link href="/benchmark">The benchmark</Link> shows what the screen catches, what it misses,
          and what it costs in false alarms.
        </li>
        <li>
          <Link href="/policy">The policy note</Link> states the scope, the retention window and the
          sign-off path in eight clauses.
        </li>
      </ul>
    </article>
  );
}
