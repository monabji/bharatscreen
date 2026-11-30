import failClosed from "@/public/data/chart-failclosed.json";

type Bucket = { n: number; flagged: number; fpr: number };

const scorable = failClosed.scorable as Bucket;
const unscorable = failClosed.unscorable as Bucket;

function Panel({
  label,
  bucket,
  note,
  tone,
  valueClass,
}: {
  label: string;
  bucket: Bucket;
  note: string;
  tone: string;
  valueClass: string;
}) {
  const pct = Math.max(bucket.fpr * 100, 0);
  return (
    <div className="bg-panel px-4 py-4">
      <p className="font-data text-[9.5px] uppercase tracking-[0.09em] text-muted">{label}</p>
      <p className="mt-1.5 font-data text-[28px] font-semibold leading-none text-ink">{bucket.n}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-muted">{note}</p>

      <div className="mt-3 h-2.5 w-full border border-line bg-paper">
        <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 flex items-baseline gap-1.5 text-[11.5px]">
        <span className="font-data font-semibold text-ink">{bucket.flagged}</span>
        <span className="text-muted">flagged</span>
        <span className={`ml-auto font-data font-semibold ${valueClass}`}>
          {pct.toFixed(pct < 10 ? 1 : 0)}%
        </span>
      </p>
    </div>
  );
}

export function FailClosedChart() {
  return (
    <figure className="border border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[13px] font-semibold text-ink">
          Why half of the harmless sequences get REVIEW
        </h3>
        <p className="mt-0.5 text-[11px] text-muted">
          Splitting the {failClosed.harmless} harmless records by whether the pipeline could score
          them at all.
        </p>
      </div>

      <div className="grid gap-px border-b border-line bg-line sm:grid-cols-2">
        <Panel
          label="Fully scored"
          bucket={scorable}
          note="Enough sequence to find and score an open reading frame."
          tone="bg-review"
          valueClass="text-pass"
        />
        <Panel
          label="Could not be scored"
          bucket={unscorable}
          note="Too short, truncated before a stop codon, or over the 400 aa scoring cap."
          tone="bg-review"
          valueClass="text-ink"
        />
      </div>

      <figcaption className="px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft">
        <strong className="text-ink">
          The {(failClosed.triageFpr * 100).toFixed(1)}% figure is not model error.
        </strong>{" "}
        {unscorable.flagged} of the {failClosed.flagged} flags come from fragments the pipeline could
        not score, and an unscored fragment is never allowed to PASS. On the{" "}
        {scorable.n} harmless sequences that could be scored end to end, the false-positive rate is{" "}
        <strong className="text-ink">{(scorable.fpr * 100).toFixed(1)}%</strong>. A false REVIEW costs
        an analyst two minutes. A false PASS can let a hazard through.
      </figcaption>
    </figure>
  );
}
