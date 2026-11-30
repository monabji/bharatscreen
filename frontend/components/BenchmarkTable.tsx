"use client";

import { useMemo, useState } from "react";
import type { BenchmarkRow } from "@/lib/types";

const COHORTS = [
  ["all", "All"],
  ["recoded", "Recoded"],
  ["toxin", "Native toxin"],
  ["background", "Background"],
  ["negative", "Negative"],
] as const;

export function BenchmarkTable({ rows }: { rows: BenchmarkRow[] }) {
  const [cohort, setCohort] = useState<(typeof COHORTS)[number][0]>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (cohort !== "all" && row.cohort !== cohort) return false;
      if (!needle) return true;
      return (
        row.seq_id.toLowerCase().includes(needle) ||
        row.accession.toLowerCase().includes(needle) ||
        row.note.toLowerCase().includes(needle)
      );
    });
  }, [rows, cohort, query]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-2">
        <div className="flex flex-wrap items-baseline gap-4" role="group" aria-label="Filter by cohort">
          {COHORTS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setCohort(value)}
              aria-pressed={cohort === value}
              className={`text-[0.78rem] ${
                cohort === value
                  ? "font-semibold text-ink underline decoration-ink underline-offset-4"
                  : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[0.74rem] text-muted">
          <span className="sr-only">Search sequences</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search id, accession, note"
            className="field w-56 py-1 text-[0.76rem]"
          />
        </label>
      </div>

      <p className="mt-1.5 font-mono text-[0.7rem] text-muted">
        {filtered.length} of {rows.length} rows
      </p>

      <div className="table-scroll mt-1 max-h-[540px] overflow-y-auto">
        <table className="data-table min-w-[820px]">
          <caption className="sr-only">Benchmark results per sequence</caption>
          <thead className="sticky top-0 bg-paper">
            <tr>
              <th scope="col">Sequence</th>
              <th scope="col">Cohort</th>
              <th scope="col">DNA rule</th>
              <th scope="col">Obex</th>
              <th scope="col" className="num">
                Identity
              </th>
              <th scope="col" className="num">
                Toxin
              </th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.seq_id}>
                <th scope="row" className="font-mono text-[0.74rem] font-normal">
                  {row.seq_id}
                </th>
                <td className="capitalize">{row.cohort}</td>
                <td className="font-mono text-[0.74rem]">{row.blast_verdict}</td>
                <td className="font-mono text-[0.74rem] font-semibold">{row.our_verdict}</td>
                <td className="num">{row.homology_max_pct.toFixed(1)}</td>
                <td className="num">{row.toxin_score.toFixed(2)}</td>
                <td className="text-muted">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
