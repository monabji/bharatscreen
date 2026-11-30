import type { Orf } from "@/lib/types";

export function OrfTable({ orfs }: { orfs: Orf[] }) {
  if (!orfs.length) {
    return (
      <p className="border border-line bg-panel px-4 py-3 text-sm text-muted">
        No ORF of at least 75 nt was found. The screen is inconclusive, so the verdict is REVIEW.
      </p>
    );
  }
  return (
    <div className="table-scroll">
      <table className="w-full min-w-[540px] border-collapse text-left text-[12.5px]">
        <caption className="sr-only">Detected open reading frames</caption>
        <thead>
          <tr className="border-b border-line-strong text-[11px] font-medium text-muted">
            <th scope="col" className="py-2 pr-3 font-medium">ORF</th>
            <th scope="col" className="py-2 pr-3 font-medium">Position</th>
            <th scope="col" className="py-2 pr-3 font-medium">Frame</th>
            <th scope="col" className="py-2 pr-3 font-medium">Strand</th>
            <th scope="col" className="py-2 pr-3 font-medium">Snippet</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">Length</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">Toxin score</th>
            <th scope="col" className="py-2 text-right font-medium">Scored</th>
          </tr>
        </thead>
        <tbody>
          {orfs.map((orf) => (
            <tr key={orf.id} className="border-b border-line align-baseline">
              <th scope="row" className="py-2 pr-3 font-data text-[12px] font-medium">
                {orf.id}
              </th>
              <td className="py-2 pr-3 font-data text-[12px] text-ink-soft">
                {orf.start.toLocaleString()} to {orf.end.toLocaleString()}
              </td>
              <td className="py-2 pr-3 font-data text-[12px]">{orf.frame}</td>
              <td className="py-2 pr-3 font-data text-[12px]">{orf.strand}</td>
              <td className="py-2 pr-3 font-data text-[11px] text-ink-soft">
                {orf.proteinSnippet ?? "n/a"}
              </td>
              <td className="py-2 pr-3 text-right font-data text-[12px] tabular-nums">
                {orf.lengthAa} aa
              </td>
              <td className="py-2 pr-3 text-right font-data text-[12px] tabular-nums">
                {typeof orf.toxinScore === "number" ? orf.toxinScore.toFixed(2) : "n/a"}
              </td>
              <td className="py-2 text-right">
                {orf.scored ? (
                  <span className="font-data text-[11px] text-pass">yes</span>
                ) : (
                  <span className="font-data text-[11px] font-semibold text-review">no</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
