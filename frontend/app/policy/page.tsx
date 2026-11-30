import Link from "next/link";
import { Figure } from "@/components/figures/Figure";
import { ScopeMap } from "@/components/figures/ScopeMap";

const clauses = [
  {
    title: "What this tool is",
    body: "Obex screens DNA submitted in FASTA format and returns an advisory PASS, REVIEW, or BLOCK report. It finds open reading frames, compares the sequence with public references, and scores predicted protein function. Fixed rules combine these signals. Scores and verdicts are deterministic. A language model does not write or change them.",
  },
  {
    title: "Advisory, not clearance",
    body: "A PASS is not a safety certificate or permission to order, synthesize, or use a sequence. The Principal Investigator and Institutional Biosafety Committee must review every REVIEW or BLOCK before an order or experiment. Obex supports that review but does not replace it.",
  },
  {
    title: "What is screened",
    body: "The pipeline searches six reading frames for ORFs from ATG to a stop codon. It reports ORFs of at least 75 nt, up to a maximum of 20. MMseqs2 compares DNA against 286 public, non-hazardous fragments. ESM-2 35M, a calibrated toxin model, GO-term neighbor voting, and a nearest-fold proxy all score protein function. An unscored ORF, a truncated ORF list, or a failed pipeline branch raises the verdict to REVIEW and prevents PASS.",
  },
  {
    title: "What is not screened",
    body: "The hosted dataset contains only BSL1/BSL2-demo fragments. It does not include full select-agent genomes, full holotoxins, BSL-3/4 organisms, or live high-risk data. Obex gives no design, optimization, recoding, synthesis, cloning, expression, or culturing instructions. It accepts FASTA input and refuses requests for dual-use guidance. It gives no clinical, diagnostic, or regulatory advice, and does not certify sequences as harmless.",
  },
  {
    title: "Limits",
    body: "The model and reference set are small. A new protein with toxin-like function and no close match could still receive PASS. Analysts can see significant homology hits below the baseline's 70% identity threshold. Live folding is unavailable above 150 aa. Human review remains necessary.",
  },
  {
    title: "India alignment",
    body: "Obex follows the DBT Regulations and Guidelines for Recombinant DNA Research, 2017, and recognizes the role of the IBSC. It recommends that institutions screen synthetic DNA orders from students and labs. Each institution must decide how to adopt that step. The service runs in ap-southeast-2 (Sydney).",
  },
  {
    title: "Privacy and retention",
    body: "Obex stores inputs under a random job ID for 30 days, then deletes them. Logs contain job IDs, pipeline stages, sequence lengths, and hashes. They do not contain sequence content. Report links expire after 15 minutes. The site uses no accounts, cookies, or analytics.",
  },
  {
    title: "Contact and corrections",
    body: "Report safety concerns through the repository's private security advisory process. Do not include sequence data in a public issue. If a hosted record is found to pose a hazard, the maintainers remove it and update the manifest hash. See section 7 of SAFETY.md for incident steps.",
  },
];

export default function PolicyPage() {
  return (
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">Policy note, version 1.0</p>
        <h1>Human review determines what happens next.</h1>
        <p className="deck">
          Obex is a defensive research prototype for Indian university labs. This page states what it
          screens, what it refuses, and who remains responsible for the decision.
        </p>
        <dl className="byline">
          <div>
            <b>Authority</b>
            The repository&apos;s{" "}
            <a href="https://github.com/monabji/obex/blob/main/SAFETY.md">SAFETY.md</a> governs where
            this summary and the code disagree.
          </div>
          <div>
            <b>Applies to</b>
            The hosted demonstration at ap-southeast-2 (Sydney), its datasets, and any institution that
            adopts the screen.
          </div>
          <div>
            <b>Status</b>
            Research prototype. Not legal advice, not a regulatory filing, not a certification body.
          </div>
        </dl>
      </header>

      <Figure
        number={1}
        className="wide"
        frame="rule"
        caption="The boundary of the reference set, drawn to scale of what it is for: a screen that states its coverage is auditable. Anything in the right-hand panel is a known limit, not a silent gap."
      >
        <ScopeMap />
      </Figure>

      <h2>The clauses</h2>

      <ol className="clauses">
        {clauses.map((clause, index) => (
          <li key={clause.title}>
            <h3 className="clause-title">
              {index + 1}. {clause.title}
            </h3>
            <p className="mb-0">{clause.body}</p>
          </li>
        ))}
      </ol>

      <h2>At a glance</h2>

      <div className="table-scroll">
        <table className="data-table">
          <caption>Operating parameters of the hosted demonstration.</caption>
          <tbody>
            {[
              ["Scope", "Defensive screening only"],
              ["Data", "Public BSL-1 and BSL-2 demonstration fragments"],
              ["Verdict", "PASS, REVIEW or BLOCK, always advisory"],
              ["Sign-off", "PI and IBSC review every REVIEW and BLOCK"],
              ["Retention", "Inputs deleted after 30 days"],
              ["Logs", "Job IDs, stages, lengths and hashes; never sequence content"],
              ["Report links", "Expire after 15 minutes"],
              ["Region", "ap-southeast-2 (Sydney), AWS Free Tier"],
              ["Language model in scores", "None"],
            ].map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="w-52 font-normal text-muted">
                  {label}
                </th>
                <td className="text-ink">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-6 border-l-2 border-block pl-3 text-[0.85rem] leading-relaxed text-ink-soft">
        <strong className="text-ink">A PASS does not clear a sequence.</strong> A PASS means the model
        and the reference set found no strong signal. It does not prove the sequence is safe, and it
        is not permission to order or use it.
      </p>

      <p className="small mt-6">
        This note is a research prototype document, not legal advice. Institutions should adopt it
        through their own biosafety process. Continue to{" "}
        <Link href="/benchmark">the benchmark</Link> for the evidence behind the limits above.
      </p>
    </article>
  );
}
