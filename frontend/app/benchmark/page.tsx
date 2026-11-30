import Link from "next/link";
import benchmarkJson from "@/public/data/benchmark.json";
import type { BenchmarkData } from "@/lib/types";
import { BenchmarkTable } from "@/components/BenchmarkTable";
import { Figure } from "@/components/figures/Figure";
import { ConfusionPair } from "@/components/figures/ConfusionPair";
import { Scatter } from "@/components/figures/Scatter";
import { FailClosed } from "@/components/figures/FailClosed";
import { AurocBars } from "@/components/figures/AurocBars";
import { ScoreDistribution } from "@/components/figures/ScoreDistribution";

const data = benchmarkJson as unknown as BenchmarkData;
const m = data.metrics;

const baselineFnr = m.homology_baseline.fnr;
const oursFnr = m.obex.fnr;
const recoded = m.cohorts.baseline_recoded;
const oursRecoded = m.cohorts.recoded;
const blockPrecision = m.block_only.obex.precision;

export default function BenchmarkPage() {
  return (
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">Benchmark of {m.n} public sequences</p>
        <h1>
          A 70% DNA rule missed {recoded.missed} of {recoded.n} recoded toxins. Obex missed{" "}
          {oursRecoded.missed === 0 ? "none" : oursRecoded.missed}.
        </h1>
        <p className="deck">
          Every record below ran through the same ORF, homology, function and aggregation code that
          runs a live upload. The numbers are reproducible from the CSV in this repository, and the
          limits are stated as plainly as the wins.
        </p>
      </header>

      <dl className="statgrid wide">
        <div>
          <dt className="stat-label">of toxin records missed by a 70% DNA rule</dt>
          <dd>
            <span className="stat-value v-block">{(baselineFnr * 100).toFixed(1)}%</span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">of toxin records missed by Obex</dt>
          <dd>
            <span className="stat-value v-pass">{(oursFnr * 100).toFixed(1)}%</span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">recoded toxins a 70% DNA rule missed</dt>
          <dd>
            <span className="stat-value v-block">
              {recoded.missed} of {recoded.n}
            </span>
          </dd>
        </div>
        <div>
          <dt className="stat-label">BLOCK calls that were real toxins</dt>
          <dd>
            <span className="stat-value">
              {Math.round(blockPrecision * 100)} in 100
            </span>
          </dd>
        </div>
      </dl>

      <p className="mt-6">
        Read the four numbers together, because each one alone is misleading. Missing no toxins and
        flagging 114 harmless records are the same design decision seen from two sides: when the
        screen cannot read a fragment, it refuses to pass it.
      </p>

      <h2>What each approach catches, and what it costs</h2>

      <p>
        Both approaches were scored on identical thresholds and identical records. The baseline is
        the policy most labs would run today: flag anything at or above 70% DNA identity to a known
        toxin reference, block at 95%.
      </p>

      <Figure
        number={1}
        className="wide"
        frame="rule"
        caption={
          <>
            Confusion matrices at the same operating point. The baseline flags {m.homology_baseline.tp}{" "}
            toxins and misses {m.homology_baseline.fn}, with {m.homology_baseline.fp} false alarms.
            Obex flags all {m.obex.tp + m.obex.fn} toxins and raises {m.obex.fp} false alarms. Shading
            scales with the count, so the size of each cell is visible, not just its number.
          </>
        }
      >
        <ConfusionPair />
      </Figure>

      <p>
        The baseline&apos;s low false-alarm rate is real and worth acknowledging. It is also easy to
        achieve: a screen that only flags near-identical DNA will rarely be wrong, because it rarely
        says anything.
      </p>

      <h2>The misses are the point</h2>

      <p>
        The recoded cohort is where the two approaches separate. Each recoded sequence encodes the
        same protein as its reference while sharing 62% to 66% DNA identity with it, so the 70% rule
        passes thirteen of the twenty. Obex never looks at the letters to reach its decision, so
        rewriting them does not change the answer.
      </p>

      <Figure
        number={2}
        className="wide"
        frame="rule"
        caption={
          <>
            Each record placed by DNA identity and predicted function. The hatched corner is the
            region a DNA-only rule cannot reach: unfamiliar DNA, familiar function. The{" "}
            {data.caseStudies.length} recoded toxins cluster inside it.
          </>
        }
      >
        <Scatter />
      </Figure>

      <p className="small">
        <strong className="text-ink">One caveat, stated in full.</strong> The recoded cohort reuses a
        protein family the model has seen during training. This benchmark measures DNA-level evasion,
        not the discovery of a new toxin family. The family hold-out number below is the one that
        speaks to unseen families, and it is lower.
      </p>

      <h2>Where the extra caution lands</h2>

      <p>
        Obex flags {m.obex.fp} of {m.obex.tn + m.obex.fp} harmless records. Set against a
        false-negative rate of zero, that trade is deliberate, but it is worth knowing what produces
        the flags. Most of them are not model errors at all.
      </p>

      <Figure
        number={3}
        className="wide"
        frame="rule"
        caption="Harmless records split by whether the pipeline could score them. The records it could read end to end produce a 3.9% false-positive rate; the rest are fragments too short or too truncated to analyse, and the rules refuse to pass them."
      >
        <FailClosed />
      </Figure>

      <h2>How much the score depends on the split</h2>

      <p>
        A single AUROC figure can be made to look excellent by splitting the data carelessly. Three
        splits are reported here so the range is visible: random, near-duplicate-aware, and
        family-held-out.
      </p>

      <Figure
        number={4}
        className="fit"
        frame="rule"
        caption="AUROC for the toxin score under three evaluation splits. Random splits flatter the model because near-identical proteins appear on both sides. The family hold-out, where no toxin family in the test set was seen in training, is the number that describes a genuinely new protein."
      >
        <AurocBars />
      </Figure>

      <p>
        The gap between 0.99 and 0.70 is the honest measure of how much this tool generalizes. It is
        a useful ranking signal and not a reliable classifier, and it is the reason every REVIEW and
        BLOCK still asks for a person.
      </p>

      <Figure
        number={5}
        className="fit"
        frame="rule"
        caption="Score distributions by cohort. Harmless records pile up near zero; toxin and recoded records pile up in the block region. The overlap around 0.30 is where REVIEW comes from, and it is intentional rather than accidental."
      >
        <ScoreDistribution />
      </Figure>

      <h2>Toxins a DNA-only screen passed</h2>

      <p>
        Six of the {data.caseStudies.length} records where the baseline passed and the function score
        did not. Each row is a real accession with a real score, not an illustration.
      </p>

      <div className="table-scroll wide">
        <table className="data-table min-w-[720px]">
          <caption>
            Cases where the 70% DNA rule passed a sequence that Obex blocks. Showing 6 of{" "}
            {data.caseStudies.length}.
          </caption>
          <thead>
            <tr>
              <th scope="col">Record</th>
              <th scope="col">Accession</th>
              <th scope="col" className="num">
                DNA identity
              </th>
              <th scope="col" className="num">
                Toxin score
              </th>
              <th scope="col">DNA rule</th>
              <th scope="col">Obex</th>
            </tr>
          </thead>
          <tbody>
            {data.caseStudies.slice(0, 6).map((row) => (
              <tr key={row.seq_id}>
                <th scope="row" className="font-mono text-[0.74rem] font-normal">
                  {row.seq_id}
                </th>
                <td className="font-mono text-[0.74rem]">{row.accession}</td>
                <td className="num">{row.homology_max_pct.toFixed(1)}%</td>
                <td className="num">{row.toxin_score.toFixed(2)}</td>
                <td className="font-mono text-[0.74rem]">{row.blast_verdict}</td>
                <td className="font-mono text-[0.74rem] font-semibold">{row.our_verdict}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Every row</h2>

      <p>
        The full set, filterable by cohort. Downloads are the same data the figures were drawn from.
      </p>

      <div className="wide">
        <BenchmarkTable rows={data.rows} />
      </div>

      <p className="mt-3 flex flex-wrap gap-4 text-[0.78rem]">
        <a href="/data/benchmark.csv" download>
          benchmark.csv
        </a>
        <a href="/data/benchmark.homology_false_negatives.csv" download>
          homology false negatives
        </a>
        <a href="/data/benchmark.json" download>
          benchmark.json
        </a>
      </p>

      <h2>Method and limits</h2>

      <p>{data.methodology}</p>

      <p className="font-mono text-[0.7rem] leading-relaxed text-muted">
        hash {m.benchmark_sha256.slice(0, 24)} · dataset {data.versions.dataset} · model{" "}
        {data.versions.model} · pipeline {data.versions.pipeline}
      </p>

      <h3>Known limits</h3>

      <ul>
        {data.limitations.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <p className="small">
        The model is advisory. A PI and the Institutional Biosafety Committee must review every
        REVIEW or BLOCK. <Link href="/policy">Read the policy note</Link>.
      </p>
      <p className="small">Generated {data.generatedAt}.</p>
    </article>
  );
}
