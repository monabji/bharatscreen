"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ApiClientError, createJob } from "@/lib/api";
import type { SampleSequence } from "@/lib/types";
import { SampleSequences } from "./SampleSequences";

const MAX_BYTES = 200 * 1024;

const ERROR_HINTS: Record<string, string> = {
  INVALID_FASTA: "Check the FASTA header and use IUPAC DNA letters only.",
  TOO_MANY_SEQUENCES: "A file can contain up to 20 sequences.",
  SEQUENCE_TOO_LONG: "Each sequence must be 10,000 nt or shorter.",
  TOTAL_TOO_LONG: "The submission must be 50,000 nt or shorter.",
  BODY_TOO_LARGE: "The request must be smaller than 200 KB.",
  DAILY_CAP_REACHED: "The public demo hit today's screening limit. The saved reports below still work.",
  NETWORK: "Saved reports in the sample section still open without the API.",
};

export function Uploader({ samples }: { samples: SampleSequence[] }) {
  const router = useRouter();
  const [fasta, setFasta] = useState("");
  const [filename, setFilename] = useState("order.fasta");
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const lengthNt = fasta.replace(/^>.*$/gm, "").replace(/[^A-Za-z]/g, "").length;
  const records = (fasta.match(/^>/gm) ?? []).length || (fasta.trim() ? 1 : 0);
  const activeSample = samples.find((sample) => sample.slug === activeSlug) ?? null;
  const example = samples[0] ?? null;

  function loadSample(sample: SampleSequence) {
    setFasta(sample.fasta);
    setFilename(`${sample.slug}.fasta`);
    setActiveSlug(sample.slug);
    setError(null);
    window.setTimeout(() => {
      textarea.current?.focus();
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      textarea.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
      });
    }, 0);
  }

  function clearSequence() {
    setFasta("");
    setFilename("order.fasta");
    setActiveSlug(null);
    setError(null);
  }

  async function loadFile(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError({ code: "BODY_TOO_LARGE", message: "File is larger than 200 KB." });
      return;
    }
    const text = await file.text();
    setFasta(text);
    setFilename(file.name);
    setActiveSlug(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!fasta.trim()) {
      setError({ code: "INVALID_FASTA", message: "Paste a FASTA sequence, choose a file, or load a sample." });
      return;
    }
    setBusy(true);
    try {
      const job = await createJob(fasta, filename);
      router.push(`/report?job=${encodeURIComponent(job.jobId)}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ code: "INTERNAL", message: "Unexpected error. Try again." });
      }
      setBusy(false);
    }
  }

  return (
    <div>
      <form onSubmit={submit}>
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-ink">Screen a DNA sequence</h2>
          <span className="font-data text-[10px] text-muted">
            FASTA · 1–20 records · 10,000 nt each
          </span>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (file) void loadFile(file);
          }}
          className={`border-2 border-dashed bg-panel p-3 transition-colors ${
            dragging ? "border-accent bg-accent-soft" : "border-line-strong"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
            <label htmlFor="fasta" className="text-[13px] font-medium text-ink">
              {activeSample ? `${activeSample.title} loaded` : "Paste FASTA"}
            </label>
            <div className="flex items-center gap-2">
              <span className="font-data text-[10px] text-muted">
                {fasta.trim()
                  ? `${records} record${records === 1 ? "" : "s"} · ${lengthNt.toLocaleString()} nt`
                  : "No sequence loaded"}
              </span>
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="border border-line-strong bg-paper px-3 py-1.5 text-[11px] font-medium text-ink hover:border-ink"
              >
                Choose file
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".fasta,.fa,.txt,.fna"
                className="sr-only"
                aria-label="Upload a FASTA file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadFile(file);
                  event.target.value = "";
                }}
              />
            </div>
          </div>

          <textarea
            id="fasta"
            ref={textarea}
            value={fasta}
            onChange={(event) => {
              setFasta(event.target.value);
              setActiveSlug(null);
            }}
            rows={8}
            spellCheck={false}
            aria-describedby="fasta-help"
            placeholder={">my_gene\nATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGG…"}
            className="w-full resize-y border border-line bg-paper px-3 py-2 font-data text-[12px] leading-5 text-ink outline-none focus:border-accent"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <p id="fasta-help" aria-live="polite" className="text-[11px] text-muted">
                {activeSample
                  ? "Sample loaded. Screen it, or replace it with your own order."
                  : ".fasta .fa .txt / 20 sequences / 10,000 nt each / 50,000 nt total"}
              </p>
              {fasta ? (
                <button
                  type="button"
                  onClick={clearSequence}
                  className="border-b border-line-strong text-[11px] text-muted hover:text-ink"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 bg-ink px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent disabled:cursor-wait disabled:bg-muted"
            >
              {busy ? "Starting screen…" : activeSample ? "Screen this sample →" : "Screen sequence →"}
            </button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11.5px]">
          {example ? (
            <>
              <span className="text-muted">No sequence handy?</span>
              <button
                type="button"
                onClick={() => loadSample(example)}
                className="border border-line-strong bg-paper px-2.5 py-1 text-[11px] font-medium text-ink hover:border-ink"
              >
                Load GFP example
              </button>
            </>
          ) : null}
          <a href="#samples" className="border-b border-line-strong text-muted hover:text-ink">
            Browse sample sequences ↓
          </a>
        </div>

        {error ? (
          <div role="alert" className="mt-3 border-l-4 border-block bg-block-soft px-3 py-2 text-[12.5px]">
            <p className="font-semibold text-block">{error.code.replaceAll("_", " ")}</p>
            <p className="mt-0.5 text-ink-soft">{error.message}</p>
            {ERROR_HINTS[error.code] ? (
              <p className="mt-1 text-[11.5px] text-muted">{ERROR_HINTS[error.code]}</p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-2.5 max-w-2xl text-[11px] leading-relaxed text-muted">
          Stored under a random job ID for 30 days. Never written to application logs. Screening does
          not certify safety and never provides design or synthesis guidance.
        </p>
        <input type="hidden" name="filename" value={filename} readOnly />
      </form>

      <SampleSequences samples={samples} activeSlug={activeSlug} onLoad={loadSample} />
    </div>
  );
}
