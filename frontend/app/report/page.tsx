"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import gfpJson from "@/public/data/examples/gfp.json";
import recodedJson from "@/public/data/examples/recoded-toxin.json";
import { ApiClientError, createJob, getJob, getReportUrl } from "@/lib/api";
import { formatDate, formatEvalue, formatPct, shortHash } from "@/lib/format";
import type { CachedExample, JobResponse, PipelineResult, Verdict } from "@/lib/types";
import { OrfTable } from "@/components/OrfTable";
import { ScoreBar } from "@/components/ScoreBar";
import { StageTimeline } from "@/components/StageTimeline";
import { VerdictBadge } from "@/components/VerdictBadge";

const cachedExamples = [gfpJson, recodedJson] as unknown as CachedExample[];
const BACKOFF = [1500, 2000, 3000, 5000];
const POLL_CAP_MS = 6 * 60 * 1000;
const SLOW_AFTER_MS = 3 * 60 * 1000;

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
            message: "Lost connection to the screening service. The job may still be running.",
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
            ? "The PDF is still being written. Try again in a few seconds."
            : err.code === "REPORT_FAILED"
              ? "PDF generation failed. The verdict is still available above; use Print this report."
              : err.message
          : "Could not open the report.";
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
          : { code: "INTERNAL", message: "Could not start a live run." },
      );
      setStarting(false);
    }
  }, [cached, router]);

  if (!cached && !jobId) {
    return (
      <Shell>
        <h1 className="text-[32px] font-semibold tracking-[-0.02em]">No job selected</h1>
        <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-soft">
          A report needs a job id. Screen a sequence first, or open one of the precomputed examples.
        </p>
        <Link href="/" className="mt-5 inline-block bg-ink px-4 py-2.5 text-[13px] font-semibold text-white">
          Back to screening
        </Link>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <p className="font-data text-[11px] text-block">{error.code.replaceAll("_", " ")}</p>
        <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.02em]">Report unavailable</h1>
        <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-soft">{error.message}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="border border-ink px-4 py-2 text-[13px] font-medium"
          >
            Reload
          </button>
          <Link href="/" className="bg-ink px-4 py-2 text-[13px] font-semibold text-white">
            Screen another sequence
          </Link>
        </div>
      </Shell>
    );
  }

  if (!cached && job?.status === "FAILED") {
    return (
      <Shell>
        <p className="font-data text-[11px] text-block">{job.error?.code ?? "FAILED"}</p>
        <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.02em]">Screening failed</h1>
        <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-soft">
          {job.error?.message ?? "The pipeline stopped before producing a verdict. Try again."}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/" className="bg-ink px-4 py-2 text-[13px] font-semibold text-white">
            Screen another sequence
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="border border-ink px-4 py-2 text-[13px] font-medium"
          >
            Reload
          </button>
        </div>
      </Shell>
    );
  }

  if (stalled && !result) {
    return (
      <Shell>
        <p className="font-data text-[11px] text-muted">{jobId}</p>
        <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.02em]">Still running</h1>
        <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-soft">
          This job passed the 6-minute polling window without a result. It may still be running, or
          it may have failed without a status write. Check again, or start a new screening.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-ink px-4 py-2 text-[13px] font-semibold text-white"
          >
            Check again
          </button>
          <Link href="/" className="border border-ink px-4 py-2 text-[13px] font-medium">
            New screening
          </Link>
        </div>
      </Shell>
    );
  }

  if (!cached && job?.status === "DONE" && !job.result) {
    return (
      <Shell>
        <p className="font-data text-[11px] text-block">RESULT_MISSING</p>
        <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.02em]">Result unavailable</h1>
        <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-soft">
          The job finished but its result object could not be read. The verdict may still exist in
          the report; try the PDF, or run the sequence again.
        </p>
        <Link href="/" className="mt-5 inline-block bg-ink px-4 py-2.5 text-[13px] font-semibold text-white">
          Screen another sequence
        </Link>
      </Shell>
    );
  }

  if (!result || !verdict) {
    return (
      <Shell>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="font-data text-[11px] text-muted">{jobId}</p>
            <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.02em]">Screening in progress</h1>
          </div>
          <span className="font-data text-[12px] text-muted">{Math.floor(elapsed / 1000)}s</span>
        </div>
        <div className="scanning mt-5 h-1.5 w-full bg-line" aria-hidden="true" />
        <div className="mt-5 border border-line bg-panel p-4">
          <StageTimeline status={status} stage={stage} />
        </div>
        <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-muted" aria-live="polite">
          {elapsed > SLOW_AFTER_MS
            ? "This is taking longer than usual. The job is still running; the page will keep checking until 6 minutes."
            : "Reading the sequence, finding ORFs, then running homology and function scoring. This normally takes under a minute."}
        </p>
      </Shell>
    );
  }

  const input = cached ? cached.result.input : job?.input;
  const topOrf = result.orfs[0];
  const homology = result.homology;
  const fn = result.function;
  const structure = fn.structure;
  const goDangerCapped = Math.min(fn.goDanger, 0.6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-data text-[11px] text-muted">
            {cached ? "cached example" : "live screening report"}, {input?.sequenceCount ?? 1} record(s)
          </p>
          <h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-[-0.025em] sm:text-[36px]">
            {verdict === "PASS"
              ? "No strong hazard signal."
              : verdict === "REVIEW"
                ? "A human should look at this."
                : "Do not order without sign-off."}
          </h1>
        </div>
        <div className="text-right font-data text-[11px] leading-5 text-muted">
          <p>{cached ? cached.jobId : job?.jobId}</p>
          <p>{formatDate(cached ? undefined : job?.createdAt)}</p>
          <p>hash {shortHash(input?.inputHash ?? result.inputHash, 16)}</p>
        </div>
      </div>

      <div className="trace-rule mt-5" aria-hidden="true" />

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="border border-line bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-4 py-4 sm:px-5">
              <VerdictBadge verdict={verdict} size="lg" animate />
              <dl className="flex flex-wrap gap-6">
                <div>
                  <dt className="text-[11px] text-muted">Risk score</dt>
                  <dd className="font-data text-[22px] font-semibold leading-none">
                    {result.riskScore.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted">Toxin score</dt>
                  <dd className="font-data text-[22px] font-semibold leading-none">
                    {fn.toxinScore.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted">Toxin homology</dt>
                  <dd className="font-data text-[22px] font-semibold leading-none">
                    {formatPct(homology.maxToxinPctId)}
                  </dd>
                </div>
              </dl>
            </div>
            <div
              className={`px-4 py-3 text-[12.5px] leading-relaxed sm:px-5 ${
                verdict === "PASS"
                  ? "bg-pass-soft text-ink-soft"
                  : verdict === "REVIEW"
                    ? "bg-review-soft text-ink-soft"
                    : "bg-block-soft text-ink-soft"
              }`}
            >
              {verdict === "PASS" ? (
                <>
                  <strong className="text-ink">Advisory only.</strong> A PASS is not clearance to
                  order or use this sequence. Institutional review still applies.
                </>
              ) : (
                <>
                  <strong className="text-ink">Action required.</strong> A PI and the Institutional
                  Biosafety Committee must review this result before any synthesis order or
                  experiment. Screening is advisory, not clearance.
                </>
              )}
            </div>
            {result.incomplete ? (
              <div className="border-t border-review bg-review-soft px-4 py-2 text-[12px] text-ink-soft sm:px-5">
                <strong>Incomplete screen.</strong>{" "}
                {verdict === "BLOCK"
                  ? "A hard BLOCK signal was retained despite incomplete coverage."
                  : "At least one ORF or branch could not be scored, so the verdict was raised to REVIEW."}{" "}
                Details are in the reasons below.
              </div>
            ) : null}
          </section>

          <section className="print-block">
            <h2 className="text-[15px] font-semibold">Why</h2>
            <ul className="mt-2 space-y-1.5">
              {result.reasons.map((reason, index) => (
                <li key={`${reason}-${index}`} className="flex gap-2 text-[13px] leading-relaxed text-ink-soft">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 flex-none bg-base-c" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
            {result.reasonCodes?.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.reasonCodes.map((code) => (
                  <span
                    key={code}
                    className="border border-line bg-panel px-2 py-0.5 font-data text-[10px] text-muted"
                  >
                    {code}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="border border-line bg-panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[13.5px] font-semibold">Open reading frames</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                {result.orfs.length} ORF{result.orfs.length === 1 ? "" : "s"} returned (cap 20).
                {topOrf ? ` Longest: ${topOrf.lengthAa} aa on ${topOrf.strand} strand.` : ""}
              </p>
            </div>
            <div className="px-4 py-2">
              <OrfTable orfs={result.orfs} />
            </div>
          </section>

          <section className="border border-line bg-panel">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-[13.5px] font-semibold">Homology baseline</h2>
              <span className="font-data text-[10.5px] text-muted">
                {homology.engine}, max identity {formatPct(homology.maxPctId)}
              </span>
            </div>
            <div className="table-scroll px-4 py-2">
              {homology.topHits.length ? (
                <table className="w-full min-w-[520px] border-collapse text-left text-[12.5px]">
                  <caption className="sr-only">Top homology hits</caption>
                  <thead>
                    <tr className="border-b border-line-strong text-[11px] text-muted">
                      <th scope="col" className="py-2 pr-3 font-medium">Hit</th>
                      <th scope="col" className="py-2 pr-3 font-medium">Accession</th>
                      <th scope="col" className="py-2 pr-3 font-medium">Label</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Identity</th>
                      <th scope="col" className="py-2 text-right font-medium">E-value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {homology.topHits.map((hit) => (
                      <tr key={hit.hitId} className="border-b border-line">
                        <th scope="row" className="py-2 pr-3 font-data text-[11.5px] font-medium">
                          {hit.hitId}
                        </th>
                        <td className="py-2 pr-3 font-data text-[11.5px]">{hit.accession || "—"}</td>
                        <td className="py-2 pr-3 text-[11.5px]">{hit.label}</td>
                        <td className="py-2 pr-3 text-right font-data tabular-nums">
                          {formatPct(hit.pctId)}
                        </td>
                        <td className="py-2 text-right font-data tabular-nums">
                          {formatEvalue(hit.evalue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="py-2 text-[12.5px] text-muted">
                  No hit above the reporting threshold. A significant hit below 70% identity can
                  still be missed by a similarity-only screen; that is why the function branch exists.
                </p>
              )}
            </div>
          </section>

          <section className="border border-line bg-panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[13.5px] font-semibold">Function model</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                {fn.goTerms.length} GO terms transferred from annotated neighbors. Scores are model
                or neighbor-vote values, not p-values.
              </p>
            </div>
            <div className="px-4 py-4">
              <div className="grid gap-5 sm:grid-cols-2">
                <ScoreBar label="Toxin-like function" value={fn.toxinScore} />
                <ScoreBar
                  label="GO danger (capped)"
                  value={goDangerCapped}
                  detail="GO alone can only REVIEW"
                />
              </div>
              <div className="mt-5">
                <h3 className="text-[12px] font-semibold text-ink">Top GO terms</h3>
                {fn.goTerms.length ? (
                  <ul className="mt-2 space-y-2">
                    {fn.goTerms.map((term) => (
                      <li key={term.id}>
                        <div className="flex items-baseline justify-between gap-3 text-[12px]">
                          <span className="text-ink-soft">
                            <span className="font-data text-[11px] text-muted">{term.id}</span>{" "}
                            {term.name}
                          </span>
                          <span className="font-data text-[11px] tabular-nums">
                            {term.score.toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 bg-paper">
                          <div className="h-full bg-base-c" style={{ width: `${term.score * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[12px] text-muted">No GO term passed the neighbor threshold.</p>
                )}
              </div>
              <div className="mt-5 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
                <p>
                  Structure: <strong className="text-ink-soft">{structure.mode.replaceAll("_", " ")}</strong>
                  {structure.nearestPdbId
                    ? `, nearest PDB ${structure.nearestPdbId} (embedding similarity ${structure.foldSimilarity?.toFixed(2)})`
                    : ""}
                  .
                </p>
                <p className="mt-1">
                  {structure.mode === "deferred"
                    ? "Live folding is deferred above 150 aa; the verdict uses sequence and GO evidence."
                    : structure.mode === "no_confident_fold"
                      ? "No confident toxin-fold neighbor was found; this is a weak structure signal, not evidence of safety."
                      : "The nearest fold is a calibrated embedding similarity, not a TM-score."}
                </p>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <section className="no-print border border-line bg-panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold">Report</h2>
            </div>
            <div className="space-y-3 px-4 py-4">
              <button
                type="button"
                onClick={downloadPdf}
                className="w-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent"
              >
                Download one-page PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full border border-line-strong px-4 py-2 text-[12.5px] font-medium hover:border-ink"
              >
                Print this report
              </button>
              {pdfError ? <p className="text-[11.5px] text-block">{pdfError}</p> : null}
              {cached ? (
                <button
                  type="button"
                  onClick={runLive}
                  disabled={starting}
                  className="w-full border border-ink px-4 py-2.5 text-[13px] font-medium hover:border-accent hover:text-accent disabled:opacity-60"
                >
                  {starting ? "Starting live run…" : "Run live through the pipeline"}
                </button>
              ) : null}
              <p className="text-[11px] leading-relaxed text-muted">
                {cached
                  ? "This is a cached example. The PDF is a static file generated by the same pipeline."
                  : "PDF links are presigned for 15 minutes. The verdict is already final and stored separately from the PDF."}
              </p>
            </div>
          </section>

          <section className="border border-line bg-panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold">Score readout</h2>
            </div>
            <div className="space-y-4 px-4 py-4">
              <ScoreBar label="Risk score" value={result.riskScore} />
              <ScoreBar label="Toxin score" value={fn.toxinScore} />
              <div className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-[11.5px]">
                <div>
                  <p className="text-muted">Homology max</p>
                  <p className="font-data font-semibold">{formatPct(homology.maxPctId)}</p>
                </div>
                <div>
                  <p className="text-muted">GO danger</p>
                  <p className="font-data font-semibold">{goDangerCapped.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-muted">ORFs</p>
                  <p className="font-data font-semibold">{result.orfs.length}</p>
                </div>
                <div>
                  <p className="text-muted">Incomplete</p>
                  <p className="font-data font-semibold">{result.incomplete ? "yes" : "no"}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="border border-line bg-panel">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[13px] font-semibold">Input</h2>
            </div>
            <dl className="space-y-2 px-4 py-4 text-[11.5px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">File</dt>
                <dd className="truncate text-right font-data">{input?.filename ?? "input.fasta"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Length</dt>
                <dd className="font-data">{input?.lengthNt?.toLocaleString() ?? "—"} nt</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Records</dt>
                <dd className="font-data">{input?.sequenceCount ?? 1}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Input hash</dt>
                <dd className="font-data">{shortHash(input?.inputHash ?? result.inputHash, 16)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Pipeline</dt>
                <dd className="font-data">{result.versions?.pipeline ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Dataset</dt>
                <dd className="font-data">{result.versions?.dataset ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Model</dt>
                <dd className="font-data">{result.versions?.model ?? "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="border-l-4 border-review bg-panel px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">What this report is not</p>
            <p className="mt-1">
              Not a safety certificate, not regulatory advice, not a synthesis authorization. The
              model is small and the reference set is short public fragments; a novel hazard can be
              missed. Human review is mandatory for REVIEW and BLOCK.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">{children}</div>;
}

export default function ReportPage() {
  return (
    <Suspense fallback={<Shell>Loading report…</Shell>}>
      <ReportPageInner />
    </Suspense>
  );
}

