"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ApiClientError, createJob } from "@/lib/api";

const MAX_BYTES = 200 * 1024;

const ERROR_HINTS: Record<string, string> = {
  INVALID_FASTA: "Check the FASTA headers and use only IUPAC DNA letters.",
  TOO_MANY_SEQUENCES: "Submit at most 20 sequences in one file.",
  SEQUENCE_TOO_LONG: "Each record must be 10,000 nt or shorter.",
  TOTAL_TOO_LONG: "The whole submission must be 50,000 nt or shorter.",
  BODY_TOO_LARGE: "The request must be under 200 KB.",
  DAILY_CAP_REACHED: "The public demo has hit its daily job cap. Try again tomorrow.",
  NETWORK: "Start the local API with `make api` or check the deployed URL.",
};

export function Uploader() {
  const router = useRouter();
  const [fasta, setFasta] = useState("");
  const [filename, setFilename] = useState("order.fasta");
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const lengthNt = fasta.replace(/^>.*$/gm, "").replace(/[^A-Za-z]/g, "").length;
  const records = (fasta.match(/^>/gm) ?? []).length || (fasta.trim() ? 1 : 0);

  async function loadFile(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError({ code: "BODY_TOO_LARGE", message: "File is larger than 200 KB." });
      return;
    }
    const text = await file.text();
    setFasta(text);
    setFilename(file.name);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!fasta.trim()) {
      setError({ code: "INVALID_FASTA", message: "Paste a FASTA sequence or choose a file." });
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
    <form onSubmit={submit} className="mt-7">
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
        className={`border-2 border-dashed p-3 transition-colors ${
          dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-panel"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
          <label htmlFor="fasta" className="text-[13px] font-medium text-ink">
            Paste FASTA
          </label>
          <div className="flex items-center gap-2">
            <span className="font-data text-[10px] text-muted">
              {records} record{records === 1 ? "" : "s"}, {lengthNt.toLocaleString()} nt
            </span>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="border border-line-strong bg-paper px-2.5 py-1 text-[11px] font-medium text-ink hover:border-ink"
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
              }}
            />
          </div>
        </div>
        <textarea
          id="fasta"
          value={fasta}
          onChange={(event) => setFasta(event.target.value)}
          rows={7}
          spellCheck={false}
          placeholder={">my_gene\nATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGG…"}
          className="w-full resize-y border border-line bg-paper px-3 py-2 font-data text-[12px] leading-5 text-ink outline-none focus:border-accent"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-2">
          <p className="text-[11px] text-muted">
            .fasta .fa .txt / 20 sequences / 10,000 nt each / 50,000 nt total
          </p>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 bg-ink px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent disabled:cursor-wait disabled:bg-muted"
          >
            {busy ? "Starting screening…" : "Screen this sequence"}
          </button>
        </div>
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

      <p className="mt-3 max-w-xl text-[11.5px] leading-relaxed text-muted">
        Sequences are stored under a random job id for 30 days, never written to application logs,
        and are not shared. This tool screens for risk; it does not certify safety and cannot help
        design or synthesize an agent.
      </p>
      <input type="hidden" name="filename" value={filename} readOnly />
    </form>
  );
}
