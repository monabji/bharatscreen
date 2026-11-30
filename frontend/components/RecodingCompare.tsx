import recoding from "@/public/data/recoding.json";

const WINDOW = 18;

type Codon = [string, string];

const codons = recoding.codons as Codon[];
const changed = recoding.changed as string;
const protein = recoding.protein as string[];

const window = codons.slice(0, WINDOW);
const changedInWindow = window.filter(([a, b]) => a !== b).length;

export function RecodingCompare() {
  return (
    <figure className="border border-line bg-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h3 className="text-[13px] font-semibold text-ink">
          A recoded pair from the reference set
        </h3>
        <span className="font-data text-[10px] text-muted">
          {recoding.recodedId} ← {recoding.parentId}
        </span>
      </div>

      <div className="grid gap-px border-b border-line bg-line sm:grid-cols-3">
        <div className="bg-panel px-4 py-4">
          <span className="block font-data text-[26px] font-semibold leading-none text-block">
            {recoding.basesChanged}
          </span>
          <span className="mt-1.5 block text-[11.5px] leading-snug text-muted">
            of {recoding.lengthNt.toLocaleString()} DNA bases changed
          </span>
        </div>
        <div className="bg-panel px-4 py-4">
          <span className="block font-data text-[26px] font-semibold leading-none text-ink">
            {recoding.dnaIdentityPct}%
          </span>
          <span className="mt-1.5 block text-[11.5px] leading-snug text-muted">
            DNA identity — under the 70% rule
          </span>
        </div>
        <div className="bg-panel px-4 py-4">
          <span className="block font-data text-[26px] font-semibold leading-none text-pass">
            {recoding.aminoAcidsChanged}
          </span>
          <span className="mt-1.5 block text-[11.5px] leading-snug text-muted">
            of {recoding.proteinLength} amino acids changed — identical protein
          </span>
        </div>
      </div>

      <div className="px-4 pt-4">
        <svg
          viewBox={`0 0 ${recoding.lengthNt} 26`}
          preserveAspectRatio="none"
          className="h-6 w-full"
          role="img"
          aria-label={`Barcode of ${recoding.lengthNt} DNA bases. ${recoding.basesChanged} differ from the parent sequence and ${recoding.basesIdentical} are identical.`}
        >
          <title>Base-by-base position of every change</title>
          <rect x="0" y="0" width={recoding.lengthNt} height="26" fill="var(--color-line)" opacity="0.45" />
          {[...changed].map((flag, index) =>
            flag === "1" ? (
              <rect key={index} x={index} y="0" width="0.9" height="26" fill="var(--color-block)" />
            ) : null,
          )}
        </svg>
        <p className="mt-1.5 text-[11px] text-muted">
          Every base, left to right. Red marks a base that differs from the parent sequence.
        </p>
      </div>

      <div className="px-4 py-4">
        <div className="grid grid-cols-[58px_repeat(12,minmax(0,1fr))] gap-px border border-line bg-line sm:grid-cols-[58px_repeat(18,minmax(0,1fr))]">
          <div className="bg-panel px-2 py-1.5 font-data text-[9.5px] text-muted">parent</div>
          {window.map(([parent, child], index) => (
            <div
              key={`p-${index}`}
              className={`px-1 py-1.5 text-center font-data text-[10.5px] ${
                parent !== child ? "bg-block-soft font-semibold text-block" : "bg-panel text-ink-soft"
              } ${index >= 12 ? "hidden sm:block" : ""}`}
            >
              {parent}
            </div>
          ))}

          <div className="bg-panel px-2 py-1.5 font-data text-[9.5px] text-muted">recoded</div>
          {window.map(([parent, child], index) => (
            <div
              key={`c-${index}`}
              className={`px-1 py-1.5 text-center font-data text-[10.5px] ${
                parent !== child ? "bg-block-soft font-semibold text-block" : "bg-panel text-ink-soft"
              } ${index >= 12 ? "hidden sm:block" : ""}`}
            >
              {child}
            </div>
          ))}

          <div className="bg-panel px-2 py-1.5 font-data text-[9.5px] text-muted">protein</div>
          {window.map((_, index) => (
            <div
              key={`a-${index}`}
              className={`bg-pass-soft px-1 py-1.5 text-center font-data text-[10.5px] font-semibold text-pass ${
                index >= 12 ? "hidden sm:block" : ""
              }`}
            >
              {protein[index] ?? "·"}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          First {WINDOW} codons of {codons.length}. {changedInWindow} of them are written differently;
          every one of them produces the same amino acid. The pattern continues across the whole
          sequence.
        </p>
      </div>

      <figcaption className="border-t border-line px-4 py-3 text-[12px] leading-relaxed text-ink-soft">
        <strong className="text-ink">This is the whole problem in one picture.</strong> A 70%
        DNA-identity rule looks at the top two rows and sees a different sequence. The cell reads the
        bottom row, and the bottom row never changed.
      </figcaption>
    </figure>
  );
}
