"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import { ApiClientError, createJob, getJob, getReportUrl } from "@/lib/api";
import { formatDate, formatEvalue, formatPct, shortHash } from "@/lib/format";
import type { CachedExample, JobResponse, PipelineResult, Verdict } from "@/lib/types";
import { OrfMap } from "@/components/OrfMap";
import { OrfTable } from "@/components/OrfTable";
import { VerdictBadge } from "@/components/VerdictBadge";
import { Figure } from "@/components/figures/Figure";
import { RunTimeline } from "@/components/figures/RunTimeline";
import { SignalLadder } from "@/components/figures/SignalLadder";
import { OrfProfile } from "@/components/figures/OrfProfile";
import { HomologyHits } from "@/components/figures/HomologyHits";
import { GoTerms } from "@/components/figures/GoTerms";
import { RunRecord } from "@/components/figures/RunRecord";

const cachedExamples = [gfpJson, recodedJson] as unknown as CachedExample[];
const BACKOFF = [1500, 2000, 3000, 5000];
const POLL_CAP_MS = 6 * 60 * 1000;
const SLOW_AFTER_MS = 3 * 60 * 1000;

const VERDICT_HEADLINE: Record<Verdict, string> = {
  PASS: "No strong hazard signal found.",
  REVIEW: "This result needs human review.",
  BLOCK: "Do not order before sign-off.",
};

function ReportPageInner() {
  const params = useSearchParams();
  const router = useRouter();
  const exampleSlug = params.get("example");
  const jobId = params.get("job");
  const cached = useMemo(() => {
    if (exampleSlug) return cachedExamples.find((item) => item.slug === exampleSlug) ?? null;
    if (jobId) return cachedExamples.find((item) => item.jobId === jobId) ?? null;
    return null;
  }, [exampleSlug, jobId]);

  const [job, setJob] = useState<JobResponse | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (cached || !jobId) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [cached, jobId]);

  const createdMs = job?.createdAt ? new Date(job.createdAt).getTime() : null;
  const elapsed = createdMs && now ? Math.max(0, now - createdMs) : 0;

  useEffect(() => {
    if (cached || !jobId) return;
    const controller = new AbortController();
    const startedAtMs = Date.now();
    let attempt = 0;
    let timer: number | undefined;
    let stopped = false;

    const poll = async () => {
      try {
        const next = await getJob(jobId, controller.signal);
        if (stopped) return;
        setJob(next);
        if (next.status === "DONE" || next.status === "FAILED") return;
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiClientError && err.code !== "NETWORK") {
          setError({ code: err.code, message: err.message });
          return;
        }
        if (Date.now() - startedAtMs > 60_000) {
          setError({
            code: "NETWORK",
            message: "The screening service lost its connection. Your job may still be running.",
          });
          return;
        }
      }
      if (Date.now() - startedAtMs > POLL_CAP_MS) {
        setStalled(true);
        return;
      }
      const delay = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
      attempt += 1;
      timer = window.setTimeout(poll, delay);
    };

    void poll();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [cached, jobId]);

  const result: PipelineResult | null = cached?.result ?? job?.result ?? null;
  const verdict: Verdict | null = result?.verdict ?? null;
  const status = cached ? "DONE" : job?.status ?? "QUEUED";
  const stage = cached ? "REPORTING" : job?.stage ?? "QUEUED";

  const downloadPdf = useCallback(async () => {
    setPdfError(null);
    try {
      if (cached) {
        window.open(cached.report.downloadUrl, "_blank", "noopener,noreferrer");
        return;
      }
      if (!jobId) return;
      const { url } = await getReportUrl(jobId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.code === "REPORT_NOT_READY"
            ? "The PDF is still being created. Try again in a few seconds."
            : err.code === "REPORT_FAILED"
              ? "The PDF could not be created. The verdict is above. Use Print this report instead."
              : err.message
          : "The report could not be opened.";
      setPdfError(message);
    }
  }, [cached, jobId]);

  const runLive = useCallback(async () => {
    if (!cached) return;
    setStarting(true);
    setError(null);
    try {
      const created = await createJob(cached.fasta, `${cached.slug}.fasta`);
      router.push(`/report?job=${encodeURIComponent(created.jobId)}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? { code: err.code, message: err.message }
          : { code: "INTERNAL", message: "The live screen could not be started." },
      );
      setStarting(false);
    }
  }, [cached, router]);

  if (!cached && !jobId) {
    return (
      <Notice
        kicker="No job selected"
        title="Nothing to report yet."
        body="Select a screening job, screen a sequence, or open a saved example."
        action={
          <Link href="/" className="btn btn--solid">
            Back to the screen
          </Link>
        }
      />
    );
  }

  if (error) {
    return (
      <Notice
        kicker={error.code.replaceAll("_", " ")}
        title="Report unavailable."
        body={error.message}
        action={
          <>
            <button type="button" onClick={() => window.location.reload()} className="btn btn--quiet">
              Reload
            </button>
            <Link href="/" className="btn btn--solid">
              Screen another sequence
            </Link>
          </>
        }
      />
    );
  }

  if (!cached && job?.status === "FAILED") {
    return (
      <Notice
        kicker={job.error?.code ?? "FAILED"}
        title="Screening failed."
        body={job.error?.message ?? "The pipeline stopped before producing a verdict. Try again."}
        action={
          <>
            <Link href="/" className="btn btn--solid">
              Screen another sequence
            </Link>
            <button type="button" onClick={() => window.location.reload()} className="btn btn--quiet">
              Reload
            </button>
          </>
        }
      />
    );
  }

  if (stalled && !result) {
    return (
      <Notice
        kicker={jobId ?? ""}
        title="Still running."
        body="No result arrived within six minutes. The job may still be running, or it failed. Check again or start a new screen."
        action={
          <>
            <button type="button" onClick={() => window.location.reload()} className="btn btn--solid">
              Check again
            </button>
            <Link href="/" className="btn btn--quiet">
              New screening
            </Link>
          </>
        }
      />
    );
  }

  if (!cached && job?.status === "DONE" && !job.result) {
    return (
      <Notice
        kicker="RESULT_MISSING"
        title="Result unavailable."
        body="The job finished, but the result could not be read. The verdict may still be in the PDF. Try the PDF or screen the sequence again."
        action={
          <Link href="/" className="btn btn--solid">
            Screen another sequence
          </Link>
        }
      />
    );
  }

  if (!result || !verdict) {
    return (
      <article className="sheet sheet--pad article">
        <header className="titleblock">
          <p className="kicker">Screening in progress</p>
          <h1>Reading the sequence.</h1>
          <p className="deck">
            The pipeline is finding reading frames, then running homology and function scoring. It
            usually takes less than a minute for a 2 kb order.
          </p>
          <p className="mt-3 font-mono text-[0.72rem] text-muted">
            {jobId} · {Math.floor(elapsed / 1000)}s elapsed
          </p>
        </header>

        <div className="fit">
          <RunTimeline status={status} stage={stage} />
          <div className="scanning mt-3 h-1 w-full bg-line" aria-hidden="true" />
          <p className="mt-4 max-w-2xl text-[0.85rem] leading-relaxed text-muted" aria-live="polite">
            {elapsed > SLOW_AFTER_MS
              ? "This is taking longer than usual. The page will keep checking for up to six minutes."
              : "Nothing is sent anywhere except the screening API, and sequence content is never written to application logs."}
          </p>
        </div>
      </article>
    );
  }

  const input = cached ? cached.result.input : job?.input;
  const topOrf = result.orfs[0];
  const homology = result.homology;
  const fn = result.function;
  const structure = fn.structure;
  const homologyMs = homology.ms ?? job?.branches?.homology?.ms ?? null;
  const functionMs = fn.ms ?? job?.branches?.function?.ms ?? null;
  const plain = plainSummary({
    verdict,
    orfCount: result.orfs.length,
    topLen: topOrf?.lengthAa ?? 0,
    toxinScore: fn.toxinScore,
    goTerm: fn.goDangerTerm ?? null,
    toxinPct: homology.maxToxinPctId,
  });

  return (
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">
          {cached ? "Saved example" : "Live screening report"} ·{" "}
          {input?.sequenceCount ?? 1} sequence{(input?.sequenceCount ?? 1) === 1 ? "" : "s"}
        </p>
        <h1>{VERDICT_HEADLINE[verdict]}</h1>
        <p className="deck">
          {verdict === "PASS"
            ? "The model and the reference set found no strong hazard signal. That is a first pass, not a certificate."
            : verdict === "REVIEW"
              ? "At least one signal landed in the middle band, or part of the run could not be scored. A person has to read this."
              : "A strong signal was found at the function level. Stop the order until a PI and the campus biosafety committee have reviewed it."}
        </p>
        <dl className="byline">
          <div>
            <b>Record</b>
            <span className="font-mono text-[0.72rem]">{cached ? cached.jobId : job?.jobId}</span>
          </div>
          <div>
            <b>When</b>
            {cached ? "Saved run" : formatDate(job?.createdAt)}
          </div>
          <div>
            <b>Input hash</b>
            <span className="font-mono text-[0.72rem]">
              {shortHash(input?.inputHash ?? result.inputHash, 16)}
            </span>
          </div>
        </dl>
      </header>

      <section className="wide border-y border-line-strong py-5">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <VerdictBadge verdict={verdict} size="lg" />
            <p className="mt-3 max-w-md text-[0.85rem] leading-relaxed text-ink-soft">
              {verdict === "PASS" ? (
                <>
                  <strong className="text-ink">Advisory only.</strong> PASS does not clear this
                  sequence for an order or experiment. Follow your institution&apos;s review process.
                </>
              ) : (
                <>
                  <strong className="text-ink">Action required.</strong> A PI and the Institutional
                  Biosafety Committee must review this before any synthesis order or experiment.
                </>
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 no-print">
              <button type="button" onClick={downloadPdf} className="btn btn--solid">
                Download one-page PDF
              </button>
              <button type="button" onClick={() => window.print()} className="btn btn--quiet">
                Print this report
              </button>
            </div>
            {pdfError ? <p className="mt-2 text-[0.78rem] v-block">{pdfError}</p> : null}
          </div>

          <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
            {[
              { label: "Risk score", value: result.riskScore.toFixed(2) },
              { label: "Toxin score", value: fn.toxinScore.toFixed(2) },
              { label: "Toxin DNA match", value: formatPct(homology.maxToxinPctId) },
            ].map((item) => (
              <div key={item.label}>
                <dt className="text-[0.72rem] text-muted">{item.label}</dt>
                <dd className="mt-0.5 text-[1.5rem] font-semibold leading-none tabular-nums">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {result.incomplete ? (
          <p className="mt-4 border-l-2 border-review pl-3 text-[0.8rem] leading-relaxed text-ink-soft">
            <strong className="text-ink">Screen incomplete.</strong>{" "}
            {verdict === "BLOCK"
              ? "A BLOCK signal remains despite incomplete coverage."
              : "At least one ORF or pipeline branch could not be scored, so the verdict was raised to REVIEW."}{" "}
            The reasons are listed below.
          </p>
        ) : null}
      </section>

      <h2>In plain English</h2>

      <ul className="no-list">
        {plain.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <h2>What was found in the sequence</h2>

      <p>
        The screen read all six frames and reported {result.orfs.length} protein segment
        {result.orfs.length === 1 ? "" : "s"}
        {topOrf ? `, the longest being ${topOrf.lengthAa} amino acids` : ""}. Each segment is drawn on
        the frame that produced it; arrows point in the direction the frame is read.
      </p>

      <Figure
        number={1}
        className="wide"
        frame="rule"
        caption={
          <>
            Open reading frames by frame and strand. Fill encodes the toxin-like function score:
            below 0.30 is faint, 0.30 to 0.70 is amber, 0.70 and above is red. The dashed rule
            separates the forward strand from the reverse strand, which is read right to left.
          </>
        }
      >
        <OrfMap orfs={result.orfs} lengthNt={input?.lengthNt ?? 0} />
      </Figure>

      <Figure
        number={2}
        className="fit"
        frame="rule"
        caption="Which segment carries the signal. The horizontal position is length, which is not a judgement; the vertical position is the function score, which is. A segment above 400 amino acids is left unscored rather than guessed at."
      >
        <OrfProfile orfs={result.orfs} />
      </Figure>

      <div className="wide">
        <OrfTable orfs={result.orfs} />
      </div>

      <h2>Why this verdict</h2>

      <ul>
        {result.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      {result.reasonCodes?.length ? (
        <p className="flex flex-wrap gap-1.5">
          {result.reasonCodes.map((code) => (
            <span key={code} className="chip">
              {code}
            </span>
          ))}
        </p>
      ) : null}

      <Figure
        number={3}
        className="fit"
        frame="rule"
        caption="Every score on the axis it is judged against, with the thresholds that matter marked. A number without its scale is not evidence, which is why these never appear alone in the report."
      >
        <SignalLadder
          items={[
            {
              label: "Risk score",
              value: result.riskScore,
              display: result.riskScore.toFixed(2),
              note: "weighted combination of the signals below",
              marks: [
                { at: 0.3, label: "0.30" },
                { at: 0.7, label: "0.70" },
              ],
            },
            {
              label: "Toxin-like function",
              value: fn.toxinScore,
              display: fn.toxinScore.toFixed(2),
              note: "protein model, no DNA involved",
              marks: [
                { at: 0.3, label: "0.30" },
                { at: 0.7, label: "0.70" },
              ],
            },
            {
              label: "GO danger",
              value: fn.goDanger,
              display: fn.goDanger.toFixed(2),
              note: "capped at 0.60, so GO alone can never block",
              marks: [{ at: 0.6, label: "cap" }],
            },
            {
              label: "DNA identity to a toxin",
              value: homology.maxToxinPctId / 100,
              display: formatPct(homology.maxToxinPctId),
              note: "the signal a 70% rule would use on its own",
              marks: [
                { at: 0.7, label: "70%" },
                { at: 0.95, label: "95%" },
              ],
            },
          ]}
        />
      </Figure>

      <h2>DNA similarity</h2>

      <p>
        A direct match is still the strongest single piece of evidence, so the search runs and its
        hits are printed in full. The engine is {homology.engine}, and the best toxin match is{" "}
        {formatPct(homology.maxToxinPctId)}.
      </p>

      <Figure
        number={4}
        className="fit"
        frame="rule"
        caption="Every reported hit against the two policy thresholds. A hit below 70% is still a real alignment; the line is where the policy changes its answer, not where the search stops finding matches."
      >
        <HomologyHits hits={homology.topHits} />
      </Figure>

      <div className="table-scroll wide">
        {homology.topHits.length ? (
          <table className="data-table min-w-[600px]">
            <caption>Top homology hits against the public reference fragments.</caption>
            <thead>
              <tr>
                <th scope="col">Hit</th>
                <th scope="col">Accession</th>
                <th scope="col">Label</th>
                <th scope="col" className="num">
                  Identity
                </th>
                <th scope="col" className="num">
                  E-value
                </th>
              </tr>
            </thead>
            <tbody>
              {homology.topHits.map((hit) => (
                <tr key={hit.hitId}>
                  <th scope="row" className="font-mono text-[0.72rem] font-normal">
                    {hit.hitId}
                  </th>
                  <td className="font-mono text-[0.72rem]">{hit.accession || "n/a"}</td>
                  <td>{hit.label}</td>
                  <td className="num">{formatPct(hit.pctId)}</td>
                  <td className="num">{formatEvalue(hit.evalue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="border-l-2 border-line py-1 pl-3 text-[0.85rem] text-muted">
            No hit exceeded the reporting threshold. A similarity-only screen can still miss
            significant matches below 70% identity; the function score is the second signal.
          </p>
        )}
      </div>

      <h2>Predicted function</h2>

      <p>
        {fn.goTerms.length} GO terms came from annotated neighbours. These are neighbour-vote scores
        on a 0 to 1 scale, not p-values, and they describe likely activity rather than confirmed
        activity.
      </p>

      {fn.goTerms.length ? (
        <Figure
          number={5}
          className="fit"
          frame="rule"
          caption={
            <>
              {fn.goTerms.length} predicted terms, by neighbour vote. These are scores on a 0 to 1
              scale from the nearest annotated proteins, not p-values, and they describe likely
              activity rather than confirmed activity. The danger cap of 0.60 means GO terms alone
              can raise a REVIEW but never produce a BLOCK.
            </>
          }
        >
          <GoTerms terms={fn.goTerms} />
        </Figure>
      ) : (
        <p className="border-l-2 border-line py-1 pl-3 text-[0.85rem] text-muted">
          No GO term passed the neighbour threshold.
        </p>
      )}

      <p className="mt-4">
        Structure: <strong>{structure.mode.replaceAll("_", " ")}</strong>
        {structure.nearestPdbId
          ? `, nearest PDB ${structure.nearestPdbId} (embedding similarity ${structure.foldSimilarity?.toFixed(2)})`
          : ""}
        .{" "}
        {structure.mode === "deferred"
          ? "Live folding is unavailable above 150 aa, so the verdict uses sequence and GO evidence."
          : structure.mode === "no_confident_fold"
            ? "No close toxin-fold neighbour was found. A weak signal here is not evidence of safety."
            : "The nearest-fold score is calibrated embedding similarity, not a TM-score."}
      </p>

      <h2>What was screened</h2>

      <div className="table-scroll">
        <table className="data-table">
          <caption>Run record, kept separately from the PDF.</caption>
          <tbody>
            {[
              ["File", input?.filename ?? "input.fasta"],
              ["Length", `${input?.lengthNt?.toLocaleString() ?? "n/a"} nt`],
              ["Records", String(input?.sequenceCount ?? 1)],
              ["Input hash", shortHash(input?.inputHash ?? result.inputHash, 16)],
              ["Pipeline", result.versions?.pipeline ?? "n/a"],
              ["Dataset", result.versions?.dataset ?? "n/a"],
              ["Model", result.versions?.model ?? "n/a"],
            ].map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className="w-40 font-normal text-muted">
                  {label}
                </th>
                <td className="font-mono text-[0.74rem]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {homologyMs || functionMs ? (
        <Figure
          number={6}
          className="wide"
          frame="rule"
          caption="Branch timings recorded with this run. Homology and function scoring are independent and run in parallel, so the slower branch sets the floor on wall time. These are measurements, not estimates."
        >
          <RunRecord homologyMs={homologyMs} functionMs={functionMs} />
        </Figure>
      ) : null}

      <p className="mt-6 border-l-2 border-review pl-3 text-[0.85rem] leading-relaxed text-ink-soft">
        <strong className="text-ink">Limits of this report.</strong> This is not a safety certificate,
        regulatory advice, or synthesis authorization. The model and reference set are small, so a new
        hazard could be missed. A PI and the IBSC must review every REVIEW and BLOCK.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-line pt-4 no-print">
        {cached ? (
          <>
            <button
              type="button"
              onClick={runLive}
              disabled={starting}
              className="btn btn--quiet"
            >
              {starting ? "Starting live screen…" : "Run this sequence live"}
            </button>
            <span className="text-[0.76rem] text-muted">
              Saved run with a static PDF. Re-running it live should reproduce the same verdict.
            </span>
          </>
        ) : (
          <span className="text-[0.76rem] text-muted">
            The PDF link expires after 15 minutes. The verdict is stored separately from the PDF.
          </span>
        )}
      </div>
    </article>
  );
}

function Notice({
  kicker,
  title,
  body,
  action,
}: {
  kicker: string;
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <article className="sheet sheet--pad article">
      <header className="titleblock">
        <p className="kicker">{kicker}</p>
        <h1>{title}</h1>
        <p className="deck">{body}</p>
      </header>
      <div className="flex flex-wrap items-center gap-3">{action}</div>
    </article>
  );
}

function plainSummary({
  verdict,
  orfCount,
  topLen,
  toxinScore,
  goTerm,
  toxinPct,
}: {
  verdict: Verdict;
  orfCount: number;
  topLen: number;
  toxinScore: number;
  goTerm: { name: string } | null;
  toxinPct: number;
}): string[] {
  const lines: string[] = [];

  if (orfCount === 0) {
    lines.push(
      "No protein segment long enough to analyse was found, so the screen cannot conclude anything either way.",
    );
  } else {
    lines.push(
      `The sequence contains ${orfCount} protein segment${orfCount === 1 ? "" : "s"}${
        topLen ? `, and the longest is ${topLen} amino acids` : ""
      }.`,
    );
  }

  if (toxinScore >= 0.7) {
    lines.push(
      `It scores ${toxinScore.toFixed(2)} for toxin-like function, inside the block range of 0.70 and above.`,
    );
  } else if (toxinScore >= 0.3) {
    lines.push(
      `It scores ${toxinScore.toFixed(2)} for toxin-like function, inside the review range of 0.30 to 0.70.`,
    );
  } else {
    lines.push(
      `It scores ${toxinScore.toFixed(2)} for toxin-like function, below the 0.30 review threshold.`,
    );
  }

  if (goTerm) {
    lines.push(`The closest predicted function is ${goTerm.name}.`);
  }

  if (toxinPct < 0.5) {
    lines.push("No toxin reference in our set matched this sequence at all.");
  } else if (toxinPct < 70) {
    lines.push(
      `Its closest toxin reference is ${toxinPct.toFixed(1)}% identical. That is below the 70% identity threshold, so a similarity-only check would pass this sequence.`,
    );
  } else if (toxinPct < 95) {
    lines.push(
      `Its closest toxin reference is ${toxinPct.toFixed(1)}% identical, above the 70% review threshold.`,
    );
  } else {
    lines.push(`It is ${toxinPct.toFixed(1)}% identical to a toxin reference, a direct match.`);
  }

  if (verdict === "PASS") {
    lines.push(
      "Treat this as a first pass, not a certificate. Follow your institution's review process.",
    );
  } else if (verdict === "REVIEW") {
    lines.push("Someone on your campus should look at this before the order proceeds.");
  } else {
    lines.push(
      "Do not proceed with the order until a PI and the campus biosafety committee have reviewed it.",
    );
  }

  return lines;
}

export default function ReportPage() {
  return (
    <Suspense fallback={<Notice kicker="Report" title="Loading report." body="One moment." action={null} />}>
      <ReportPageInner />
    </Suspense>
  );
}
