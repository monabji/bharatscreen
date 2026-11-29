import Link from "next/link";

const clauses = [
  {
    title: "What this tool is",
    body: "BharatScreen accepts a short, public, non-hazardous DNA sequence and returns an advisory PASS, REVIEW or BLOCK report. It finds open reading frames, compares them with a public reference set, scores protein function with a small language model and GO-term neighbour voting, and combines the evidence with fixed rules. Scores are deterministic; no language model produces or edits a verdict.",
  },
  {
    title: "Advisory, not clearance",
    body: "A PASS is not a safety certificate and is not permission to order, synthesize or use a sequence. Every REVIEW or BLOCK must be reviewed by the Principal Investigator and the Institutional Biosafety Committee before any order or experiment. BharatScreen is one input to that review, not a replacement for it.",
  },
  {
    title: "What is screened",
    body: "Six-frame ORF detection (ATG to stop, 75 nt minimum, at most 20 ORFs reported); DNA homology against 286 public non-hazardous fragments with MMseqs2; protein-function scoring with ESM-2 35M, a calibrated toxin head, GO-term kNN and a nearest-fold proxy. Any unscored ORF, truncated ORF list, or failed branch forces REVIEW and can never produce PASS.",
  },
  {
    title: "What is not screened",
    body: "No full select-agent genome, no full holotoxin, no BSL-3/4 organism and no live high-risk data is hosted. The dataset is BSL1/BSL2-demo fragments only. There is no design, optimization, recoding, synthesis, cloning, expression or culturing guidance. The app accepts FASTA, not prose instructions, and refuses dual-use requests. No clinical, diagnostic or regulatory opinion is offered, and no sequence is certified harmless.",
  },
  {
    title: "Limits",
    body: "The model is small and the reference set is deliberately small. A genuinely novel protein with toxin-like function and no homolog can still pass. A significant homology hit below the 70% identity rule is visible to an analyst even when the baseline calls it clean. Live folding is deferred above 150 aa. Human review remains mandatory.",
  },
  {
    title: "India alignment",
    body: "BharatScreen is designed around the DBT Regulations and Guidelines for Recombinant DNA Research, 2017, and the role of the IBSC. It recommends, but does not replace, institutional adoption of a screening step for every synthetic DNA order placed by students or labs. Data and service are hosted in ap-south-1 (Mumbai) for latency and data residency appropriate to Indian campuses.",
  },
  {
    title: "Privacy and retention",
    body: "Inputs are stored under a random job id for 30 days and then deleted. Application logs contain job ids, stages, lengths and hashes, never sequence content. Reports are served through 15-minute presigned links. No accounts, cookies or analytics are used.",
  },
  {
    title: "Contact and corrections",
    body: "Report a safety concern through the repository's private security advisory flow; do not post sequence data in a public issue. If a hosted record is later judged hazardous, it is removed and the manifest hash is rotated. See SAFETY.md section 7 for the incident path.",
  },
];

export default function PolicyPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <p className="text-[13px] font-medium text-base-c">Policy note, version 1.0</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[42px]">
            Screening is advice. Sign-off is human.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            BharatScreen is a defensive research prototype for Indian university labs. This note is
            the short version of the operating policy; the repository&apos;s{" "}
            <a
              href="https://github.com/monabji/bharatscreen/blob/main/SAFETY.md"
              className="border-b border-ink font-medium text-ink"
            >
              SAFETY.md
            </a>{" "}
            is authoritative when the two disagree.
          </p>

          <ol className="mt-8 space-y-6">
            {clauses.map((clause, index) => (
              <li key={clause.title} className="grid grid-cols-[32px_1fr] gap-3 border-t border-line pt-4">
                <span className="font-data text-[12px] text-muted" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold">{clause.title}</h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{clause.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <p className="mt-8 border-l-4 border-line-strong bg-panel px-3 py-2 text-[11.5px] leading-relaxed text-muted">
            This note is a research prototype document, not legal advice. Institutions should adopt
            it through their own biosafety process.
          </p>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4">
            <section className="border border-line bg-panel">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-[13px] font-semibold">At a glance</h2>
              </div>
              <dl className="space-y-3 px-4 py-4 text-[12px]">
                {[
                  ["Scope", "Defensive screening only"],
                  ["Data", "BSL1 / BSL2-demo public fragments"],
                  ["Verdict", "PASS, REVIEW or BLOCK"],
                  ["Sign-off", "PI + IBSC for REVIEW/BLOCK"],
                  ["Retention", "30 days, hashes in logs"],
                  ["Region", "ap-south-1 (Mumbai)"],
                  ["LLM in scores", "None"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="border-l-4 border-block bg-panel px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft">
              <p className="font-semibold text-ink">Do not use this as a clearance</p>
              <p className="mt-1">
                A PASS means the small model and the reference set found no strong signal. It does
                not mean the sequence is safe.
              </p>
            </section>
            <div className="flex flex-wrap gap-3 text-[12px]">
              <Link href="/benchmark" className="border-b border-ink font-medium text-ink">
                Benchmark and limits
              </Link>
              <Link href="/" className="border-b border-line-strong text-muted">
                Screen a sequence
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
