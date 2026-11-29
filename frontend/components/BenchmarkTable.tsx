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
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by cohort">
          {COHORTS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setCohort(value)}
              aria-pressed={cohort === value}
              className={`border px-2.5 py-1.5 text-[11.5px] font-medium ${
                cohort === value
                  ? "border-ink bg-ink text-white"
                  : "border-line-strong bg-panel text-ink-soft hover:border-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-[11.5px] text-muted">
          <span className="sr-only">Search sequences</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search id, accession, note"
            className="w-56 border border-line bg-panel px-2 py-1.5 text-[12px] text-ink outline-none focus:border-accent"
          />
        </label>
      </div>
      <p className="mt-2 font-data text-[10.5px] text-muted">
        {filtered.length} of {rows.length} rows
      </p>
      <div className="table-scroll mt-2 max-h-[520px] overflow-y-auto border border-line bg-panel">
        <table className="w-full min-w-[860px] border-collapse text-left text-[11.5px]">
          <caption className="sr-only">Benchmark results per sequence</caption>
          <thead className="sticky top-0 bg-panel">
            <tr className="border-b border-line-strong text-[10.5px] text-muted">
              <th scope="col" className="px-3 py-2 font-medium">Sequence</th>
              <th scope="col" className="px-2 py-2 font-medium">Cohort</th>
              <th scope="col" className="px-2 py-2 font-medium">Homology</th>
              <th scope="col" className="px-2 py-2 font-medium">BharatScreen</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Homology %</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Toxin</th>
              <th scope="col" className="px-3 py-2 font-medium">Note</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.seq_id} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-1.5 font-data font-medium">
                  {row.seq_id}
                </th>
                <td className="px-2 py-1.5 capitalize">{row.cohort}</td>
                <td className="px-2 py-1.5 font-data">{row.blast_verdict}</td>
                <td className="px-2 py-1.5 font-data font-semibold">{row.our_verdict}</td>
                <td className="px-2 py-1.5 text-right font-data tabular-nums">
                  {row.homology_max_pct.toFixed(1)}
                </td>
                <td className="px-2 py-1.5 text-right font-data tabular-nums">
                  {row.toxin_score.toFixed(2)}
                </td>
                <td className="px-3 py-1.5 text-muted">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
