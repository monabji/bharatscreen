import type { Metadata } from "next";
import Link from "next/link";
import benchmarkJson from "@/public/data/benchmark.json";
import recodingJson from "@/public/data/recoding.json";
import type { BenchmarkData } from "@/lib/types";
import { Figure } from "@/components/figures/Figure";
import { DnaToVerdict } from "@/components/figures/DnaToVerdict";
import { VerdictRules } from "@/components/figures/VerdictRules";
import { CodonTable } from "@/components/figures/CodonTable";
import { RecodingPair } from "@/components/figures/RecodingPair";
import { SixFrames } from "@/components/figures/SixFrames";
import { Scatter } from "@/components/figures/Scatter";
import { FailClosed } from "@/components/figures/FailClosed";
import { SamplePair } from "@/components/figures/SamplePair";

const benchmark = benchmarkJson as unknown as BenchmarkData;
const recoding = recodingJson;
const m = benchmark.metrics;

const recodedMissed = m.cohorts.baseline_recoded.missed;
const recodedTotal = m.cohorts.baseline_recoded.n;

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Why Obex scores protein function instead of only DNA identity, how a screen runs, and what the benchmark does and does not show.",
};

export default function AboutPage() {
  return (
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">How it works</p>
        <h1>Same protein. Different DNA.</h1>
        <p className="deck">
          A synthetic gene is a string of letters that a cell will read as instructions. Screening
          the letters answers the wrong question. This is what the right question looks like, and
          where the screen still falls short.
        </p>
        <dl className="byline">
          <div>
            <b>Scope</b>
            Defensive screening of FASTA input. No design, optimization, synthesis or culturing
            guidance.
          </div>
          <div>
            <b>Evidence</b>
            Public, non-hazardous fragments. Thresholds are fixed and published; every score in a
            report is reproducible.
          </div>
          <div>
            <b>Sign-off</b>
            A PI and the Institutional Biosafety Committee review every REVIEW and BLOCK.
          </div>
        </dl>
      </header>

      <section className="docview wide" aria-labelledby="report-title">
        <div className="docview__head">
          <h2 id="report-title" className="docview__title">
            The technical report
          </h2>
          <p className="small">
            Six pages, written for a reviewer:{" "}
            <a href="/obex-detailed-report.pdf" target="_blank" rel="noreferrer">
              open the PDF
            </a>
          </p>
        </div>
        <div className="docview__frame">
          <iframe
            src="/obex-detailed-report.pdf#view=FitH&toolbar=0"
            title="Obex technical report, six pages"
            loading="lazy"
          />
        </div>
        <div className="docview__fallback">
          <p className="small">
            The full technical report is a six-page PDF.{" "}
            <a href="/obex-detailed-report.pdf">Open it here</a>.
          </p>
        </div>
      </section>

      <p className="lede">
        Any student with a lab account can order a synthetic gene. In India that order usually leaves
        the campus with no screening step at all: the sequence goes to a vendor, and the first person
        to look at it closely is whoever handles the package. The screen described here is meant to
        sit in that gap, before the order is placed.
      </p>

      <p>
        The obvious way to screen is to compare the new sequence against sequences we already know
        are dangerous. That works when a gene is copied from a reference. It fails when the gene is
        rewritten: the same protein can be encoded by DNA that shares very little with the original,
        and a lookup sees a stranger.
      </p>

      <h2>A gene is an instruction for a protein</h2>

      <p>
        Cells do not read DNA as words. They read it in triplets, and each triplet names one amino
        acid, the building block of a protein. A gene is therefore a sentence whose words are three
        letters long. Stop codons end the sentence and mark where the protein finishes.
      </p>

      <p>
        The stretch between a start codon and a stop codon is called an{" "}
        <span className="note">
          <b>Open reading frame (ORF)</b>
          The span a cell could translate into protein without stopping: a start codon, then whole
          triplets, then a stop. Finding ORFs is how a screen guesses which parts of a long sequence
          are worth looking at.
        </span>
        open reading frame. That is the unit this tool scores. A 3,000-letter sequence is not one
        protein; it is potentially several overlapping ones, and any of them could be the reason the
        sequence was written.
      </p>

      <Figure
        number={1}
        className="wide"
        frame="rule"
        caption="The pipeline in four steps. Each step is a well-defined operation on the sequence, which is what makes the final verdict reproducible and auditable."
      >
        <DnaToVerdict />
      </Figure>

      <h2>Six ways to read the same string</h2>

      <p>
        There is a second complication before any protein exists. DNA is double-stranded, and either
        strand can carry a gene, read in opposite directions. On top of that, the reading frame can
        start at the first, second or third letter. Three offsets times two strands gives six
        possible readings, and a screen that checks only the obvious one misses five.
      </p>

      <Figure
        number={2}
        className="wide"
        frame="rule"
        caption={
          <>
            Green fluorescent protein, 900 nucleotides, all six frames. Each bar is an ORF the screen
            found; the longest is 238 amino acids on frame +2. The reverse-strand frames are read
            right to left. This record is harmless, and every segment scores under 0.10, which is the
            shape of a clean PASS.
          </>
        }
      >
        <SixFrames />
      </Figure>

      <p>
        Notice how much of the sequence produces candidate proteins. Most are short and meaningless,
        but the screen cannot know that in advance, so it scores what it can find and records what it
        could not. That record is what later stops a partial run from being reported as a PASS.
      </p>

      <h2>The code is redundant, so the letters can be rearranged</h2>

      <p>
        Here is the fact that breaks sequence matching. Sixty-four triplets encode twenty amino acids
        and three stop signals, so most amino acids have several spellings. Glycine has four. Leucine
        and serine have six. The code is redundant by design, and that redundancy is a free channel
        for anyone who wants DNA that does not look like the DNA everyone is watching.
      </p>

      <Figure
        number={3}
        className="fit"
        frame="rule"
        caption="The standard genetic code, grouped by the chemical class of each amino acid. Redundancy is not a corner case: it is the normal condition of the table. Any amino acid with more than one codon can be re-spelled without changing the protein."
      >
        <CodonTable />
      </Figure>

      <p>
        Rewriting a gene to use different codons is called{" "}
        <span className="note">
          <b>Recoding</b>
          Replacing codons with synonymous ones, so the protein is identical and the DNA is not.
          Legitimate uses include codon optimization for a host organism. The same operation removes
          the signal a similarity search depends on.
        </span>
        recoding. It is an ordinary, well-documented technique with legitimate uses, which is exactly
        why a screen cannot treat unfamiliar DNA as reassuring.
      </p>

      <Figure
        number={4}
        className="wide"
        frame="rule"
        caption={
          <>
            One real recoded pair. {recoding.basesChanged} bases differ out of {recoding.lengthNt.toLocaleString()}, leaving{" "}
            <b>63.3% DNA identity</b>, comfortably below a 70% rule. The protein is{" "}
            <b>100% identical</b>: not a single amino acid changed. A DNA lookup sees a different
            molecule; the cell does not.
          </>
        }
      >
        <RecodingPair />
      </Figure>

      <p>
        The benchmark set contains twenty pairs like this. A 70% DNA-identity rule missed{" "}
        {recodedMissed} of the {recodedTotal}. The function score, which never looks at the letters,
        missed none.
      </p>

      <Figure
        number={5}
        className="wide"
        frame="rule"
        caption={
          <>
            Two real runs, side by side, same code and same thresholds. The colour strip under each
            name is the first stretch of actual sequence. The recoded phospholipase passes a 70% DNA
            rule at <b>63.3% identity</b> and blocks at <b>0.99</b> function; the fluorescent protein
            is unremarkable on both axes and passes.
          </>
        }
      >
        <SamplePair />
      </Figure>

      <h2>What the screen computes instead</h2>

      <p>
        Obex translates every ORF and asks a small protein language model whether the resulting
        chain looks like a toxin. Separately, a nearest-neighbour vote over annotated proteins
        suggests Gene Ontology terms, the standard vocabulary for what a protein does. A DNA
        similarity search still runs, because a direct match is the strongest evidence available; it
        is one input among three rather than the whole test.
      </p>

      <p>
        The signals are then combined by fixed rules. No language model writes the verdict, and no
        language model writes the report text. Given the same input and the same versions, the same
        verdict comes out, which is what makes the report something a committee can rely on rather
        than argue with.
      </p>

      <Figure
        number={6}
        className="fit"
        frame="rule"
        caption="The decision step. Note the asymmetry: evidence can push a result towards caution, but a gap in coverage can never pull it towards PASS. That is the difference between a screening aid and a rubber stamp."
      >
        <VerdictRules />
      </Figure>

      <h2>What it costs, and where it fails</h2>

      <p>
        Reading function instead of letters catches recoded toxins, and it also produces more false
        alarms. Both effects are visible in the same plot, so the trade is stated rather than hidden.
      </p>

      <Figure
        number={7}
        className="wide"
        frame="rule"
        caption={
          <>
            Every benchmark record, placed by DNA identity and predicted function. A DNA-only rule
            can only read along the horizontal axis; the hatched corner is invisible to it. The{" "}
            13 recoded toxins sit inside that corner, which is precisely why they are the hard case.
          </>
        }
      >
        <Scatter />
      </Figure>

      <p>
        The cost lands on harmless records. Over half of them are flagged, which sounds damning until
        the flags are split by cause.
      </p>

      <Figure
        number={8}
        className="wide"
        frame="rule"
        caption="Harmless records split by whether the pipeline could score them at all. Records it could read end to end have a 3.9% false-positive rate. The rest are not model errors; they are fragments too short or too truncated to analyse, which the rules refuse to pass."
      >
        <FailClosed />
      </Figure>

      <p>
        The honest weakness is a toxin family the model has never seen. Under family hold-out the
        score&apos;s AUROC is 0.70, which is a useful ranking signal and not a reliable one. A novel
        protein with toxin-like activity and no close relative in the reference set can still reach
        PASS. The benchmark page states the number next to a chart of all three evaluation splits
        rather than quoting only the flattering one.
      </p>

      <dl className="statgrid wide">
        <div>
          <dt className="stat-label">Recoded toxins a 70% DNA rule missed</dt>
          <dd>
            <span className="stat-value v-block">
              {recodedMissed}/{recodedTotal}
            </span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">Recoded toxins Obex missed</dt>
          <dd>
            <span className="stat-value v-pass">0/{recodedTotal}</span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">False-positive rate on records it could score</dt>
          <dd>
            <span className="stat-value">3.9%</span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">AUROC on a toxin family it never saw</dt>
          <dd>
            <span className="stat-value v-review">0.70</span>
          </dd>
        </div>
      </dl>

      <h2>Who this is for</h2>

      <p>
        A student who would rather find out now than during an inquiry. A PI who needs a record they
        can read in two minutes and either sign or send back. A biosafety officer who needs a first
        pass over the orders already on their desk, not another PDF to chase. The screen is built
        around that review, not around clearing sequences.
      </p>

      <p className="small">
        Obex does not certify a sequence as safe, does not provide synthesis or design guidance, and
        is not a substitute for the Institutional Biosafety Committee. Read the{" "}
        <Link href="/policy">policy note</Link> for scope, retention and the sign-off path, or{" "}
        <Link href="/benchmark">the benchmark</Link> for the numbers above in full.
      </p>

      <p className="mt-6">
        <Link href="/" className="btn btn--solid">
          Screen a DNA sequence
        </Link>
      </p>
    </article>
  );
}
