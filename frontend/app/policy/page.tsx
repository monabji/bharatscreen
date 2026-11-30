import Link from "next/link";

const clauses = [
  {
    title: "What this tool is",
    body: "BharatScreen screens DNA submitted in FASTA format and returns an advisory PASS, REVIEW, or BLOCK report. It finds open reading frames, compares the sequence with public references, and scores predicted protein function. Fixed rules combine these signals. Scores and verdicts are deterministic. A language model does not write or change them.",
  },
  {
    title: "Advisory, not clearance",
    body: "A PASS is not a safety certificate or permission to order, synthesize, or use a sequence. The Principal Investigator and Institutional Biosafety Committee must review every REVIEW or BLOCK before an order or experiment. BharatScreen supports that review but does not replace it.",
  },
  {
    title: "What is screened",
    body: "The pipeline searches six reading frames for ORFs from ATG to a stop codon. It reports ORFs of at least 75 nt, up to a maximum of 20. MMseqs2 compares DNA against 286 public, non-hazardous fragments. ESM-2 35M, a calibrated toxin model, GO-term neighbor voting, and a nearest-fold proxy score predicted protein function. An unscored ORF, a truncated ORF list, or a failed pipeline branch raises the verdict to REVIEW and prevents PASS.",
  },
  {
    title: "What is not screened",
    body: "The hosted dataset contains only BSL1/BSL2-demo fragments. It does not include full select-agent genomes, full holotoxins, BSL-3/4 organisms, or live high-risk data. BharatScreen gives no design, optimization, recoding, synthesis, cloning, expression, or culturing instructions. It accepts FASTA input and refuses requests for dual-use guidance. It gives no clinical, diagnostic, or regulatory advice, and does not certify sequences as harmless.",
  },
  {
    title: "Limits",
    body: "The model and reference set are small. A new protein with toxin-like function and no close match could still receive PASS. Analysts can see significant homology hits below the baseline's 70% identity threshold. Live folding is unavailable above 150 aa. Human review remains necessary.",
  },
  {
    title: "India alignment",
    body: "BharatScreen follows the DBT Regulations and Guidelines for Recombinant DNA Research, 2017, and recognizes the role of the IBSC. It recommends that institutions screen synthetic DNA orders from students and labs. Each institution must decide how to adopt that step. The service runs in ap-south-1 (Mumbai).",
  },
  {
    title: "Privacy and retention",
    body: "BharatScreen stores inputs under a random job ID for 30 days, then deletes them. Logs contain job IDs, pipeline stages, sequence lengths, and hashes. They do not contain sequence content. Report links expire after 15 minutes. The site uses no accounts, cookies, or analytics.",
  },
  {
    title: "Contact and corrections",
    body: "Report safety concerns through the repository's private security advisory process. Do not include sequence data in a public issue. If a hosted record is found to pose a hazard, the maintainers remove it and update the manifest hash. See section 7 of SAFETY.md for incident steps.",
  },
];

export default function PolicyPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <p className="text-[13px] font-medium text-base-c">Policy note, version 1.0</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[42px]">
            Human review determines what happens next.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
            BharatScreen is a defensive research prototype for Indian university labs. This page
            summarizes its operating policy. The repository&apos;s{" "}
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
                  ["Data", "Public BSL1 / BSL2-demo fragments"],
                  ["Verdict", "PASS, REVIEW or BLOCK"],
                  ["Sign-off", "PI and IBSC review REVIEW/BLOCK"],
                  ["Retention", "30 days. Logs contain hashes"],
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
              <p className="font-semibold text-ink">A PASS does not clear a sequence</p>
              <p className="mt-1">
                A PASS means the model and reference set found no strong signal. It does not prove
                the sequence is safe.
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
