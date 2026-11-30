import type { Orf } from "@/lib/types";

export function OrfTable({ orfs }: { orfs: Orf[] }) {
  if (!orfs.length) {
    return (
      <p className="border-l-2 border-review py-1 pl-3 text-[0.82rem] text-ink-soft">
        No ORF of at least 75 nt was found. The screen is inconclusive, so the verdict is REVIEW.
      </p>
    );
  }
  return (
    <div className="table-scroll">
      <table className="data-table min-w-[640px]">
        <caption className="sr-only">Detected open reading frames</caption>
        <thead>
          <tr>
            <th scope="col">ORF</th>
            <th scope="col">Position</th>
            <th scope="col">Frame</th>
            <th scope="col">Snippet</th>
            <th scope="col" className="num">
              Length
            </th>
            <th scope="col" className="num">
              Toxin score
            </th>
            <th scope="col">Scored</th>
          </tr>
        </thead>
        <tbody>
          {orfs.map((orf) => (
            <tr key={orf.id} className="align-baseline">
              <th scope="row" className="font-mono text-[0.74rem] font-normal">
                {orf.id}
              </th>
              <td className="font-mono text-[0.74rem] text-ink-soft">
                {orf.start.toLocaleString()}–{orf.end.toLocaleString()}
              </td>
              <td className="font-mono text-[0.74rem]">
                {orf.strand === "-" ? "−" : "+"}
                {((orf.frame - 1) % 3) + 1}
              </td>
              <td className="font-mono text-[0.7rem] text-ink-soft">
                {orf.proteinSnippet ?? "n/a"}
              </td>
              <td className="num">{orf.lengthAa} aa</td>
              <td className="num">
                {typeof orf.toxinScore === "number" ? orf.toxinScore.toFixed(2) : "n/a"}
              </td>
              <td>
                {orf.scored ? (
                  <span className="font-mono text-[0.72rem]">yes</span>
                ) : (
                  <span className="font-mono text-[0.72rem] font-semibold v-review">no</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
