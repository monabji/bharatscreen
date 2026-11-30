import type { Orf } from "@/lib/types";
import { P, HatchDefs } from "./plot";
import { CHEM_COLOR, CHEM_LABEL, CHEM_OF } from "./residues";

const TILES = 24;
const TILE_W = 19;
const TILE_H = 24;

/**
 * The protein itself, as coloured residue tiles. Same visual grammar as the
 * genetic-code plate: one letter per cell, fill from the chemistry palette.
 * The pipeline stores only the first residues, so the strip says so instead of
 * implying the whole protein is on the page.
 */
export function ResidueStrip({ orf, blocked = false }: { orf: Orf; blocked?: boolean }) {
  const snippet = (orf.proteinSnippet ?? "").replace(/\s+/g, "").toUpperCase();
  const shown = snippet.slice(0, TILES).split("");
  const withheld = shown.length === 0;
  const remaining = Math.max(0, orf.lengthAa - shown.length);
  const W = 520;
  const H = 158;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={
        withheld
          ? `${orf.id} is ${orf.lengthAa} amino acids long. Its sequence is withheld at the BLOCK tier, so no residues are shown.`
          : `${orf.id} is ${orf.lengthAa} amino acids long. The first ${shown.length} residues are shown as one-letter tiles coloured by chemical class; the remaining ${remaining} are not stored in the report.`
      }
    >
      <title>The protein this segment would build</title>
      <HatchDefs id="residue-withheld" color="rgba(0,0,0,0.22)" />

      <text className="fig-sans" x={0} y={10} fontSize="10" fill={P.muted}>
        {withheld ? "sequence withheld" : `first ${shown.length} of ${orf.lengthAa} residues`}
      </text>

      {Array.from({ length: TILES }, (_, index) => {
        const letter = shown[index];
        const chem = letter ? CHEM_OF[letter] ?? "nonpolar" : null;
        const fill = chem && chem !== "stop" ? CHEM_COLOR[chem] : "url(#residue-withheld)";
        return (
          <g key={index}>
            <rect
              x={index * TILE_W}
              y={18}
              width={TILE_W}
              height={TILE_H}
              fill={withheld ? "url(#residue-withheld)" : fill}
              stroke={P.white}
              strokeWidth="1"
            />
            <text
              className="fig-mono"
              x={index * TILE_W + TILE_W / 2 - 0.5}
              y={18 + TILE_H / 2 + 3.5}
              fontSize="10"
              fontWeight="600"
              textAnchor="middle"
              fill={withheld ? P.faint : P.ink}
            >
              {withheld ? "·" : letter}
            </text>
          </g>
        );
      })}

      {remaining > 0 && !withheld ? (
        <g>
          <rect
            x={0}
            y={52}
            width={TILES * TILE_W}
            height={14}
            fill={P.wash}
            stroke={P.rule}
            strokeWidth="0.7"
          />
          <text className="fig-sans" x={8} y={63} fontSize="9.5" fill={P.muted}>
            {remaining.toLocaleString()} further residue{remaining === 1 ? "" : "s"}, length known
            but sequence not stored in the report
          </text>
        </g>
      ) : null}

      <g transform={`translate(0, ${remaining > 0 && !withheld ? 90 : 62})`}>
        {(["nonpolar", "polar", "acidic", "basic"] as const).map((chem, i) => (
          <g key={chem} transform={`translate(${i * 96}, 0)`}>
            <rect x={0} y={-8} width="9" height="9" fill={CHEM_COLOR[chem]} stroke={P.rule} strokeWidth="0.6" />
            <text className="fig-sans" x={13} y={0.5} fontSize="9.5" fill={P.muted}>
              {CHEM_LABEL[chem]}
            </text>
          </g>
        ))}
        {withheld ? (
          <g transform={`translate(384, 0)`}>
            <rect x={0} y={-8} width="9" height="9" fill="url(#residue-withheld)" stroke={P.rule} strokeWidth="0.6" />
            <text className="fig-sans" x={13} y={0.5} fontSize="9.5" fill={P.muted}>
              not stored
            </text>
          </g>
        ) : null}
      </g>

      <text className="fig-sans" x={0} y={H - 24} fontSize="9.5" fill={P.muted}>
        {withheld
          ? blocked
            ? "At BLOCK tier the sequence is deliberately not written into the report."
            : "No residues were stored for this segment."
          : "Letter colour is chemical class, not a score."}
      </text>
      <text className="fig-sans" x={0} y={H - 11} fontSize="9.5" fill={P.muted}>
        {withheld
          ? "Length and score are enough to decide what to do next."
          : "The model scores the whole segment, not these residues individually."}
      </text>
    </svg>
  );
}
