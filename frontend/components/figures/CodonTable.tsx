import { P, HatchDefs } from "./plot";

type Chem = "nonpolar" | "polar" | "acidic" | "basic" | "stop";

const CLASS: Record<string, Chem> = {
  G: "nonpolar", A: "nonpolar", V: "nonpolar", L: "nonpolar", I: "nonpolar",
  M: "nonpolar", P: "nonpolar", F: "nonpolar", W: "nonpolar",
  S: "polar", T: "polar", C: "polar", Y: "polar", N: "polar", Q: "polar",
  D: "acidic", E: "acidic",
  K: "basic", R: "basic", H: "basic",
  "*": "stop",
};

const FILL: Record<Chem, string> = {
  nonpolar: "#dbe6dc",
  polar: "#dde4ee",
  acidic: "#f0e2d6",
  basic: "#e7dcea",
  stop: "url(#codon-stop)",
};

const CODE: Record<string, string> = {
  TTT: "F", TTC: "F", TTA: "L", TTG: "L",
  TCT: "S", TCC: "S", TCA: "S", TCG: "S",
  TAT: "Y", TAC: "Y", TAA: "*", TAG: "*",
  TGT: "C", TGC: "C", TGA: "*", TGG: "W",
  CTT: "L", CTC: "L", CTA: "L", CTG: "L",
  CCT: "P", CCC: "P", CCA: "P", CCG: "P",
  CAT: "H", CAC: "H", CAA: "Q", CAG: "Q",
  CGT: "R", CGC: "R", CGA: "R", CGG: "R",
  ATT: "I", ATC: "I", ATA: "I", ATG: "M",
  ACT: "T", ACC: "T", ACA: "T", ACG: "T",
  AAT: "N", AAC: "N", AAA: "K", AAG: "K",
  AGT: "S", AGC: "S", AGA: "R", AGG: "R",
  GTT: "V", GTC: "V", GTA: "V", GTG: "V",
  GCT: "A", GCC: "A", GCA: "A", GCG: "A",
  GAT: "D", GAC: "D", GAA: "E", GAG: "E",
  GGT: "G", GGC: "G", GGA: "G", GGG: "G",
};

const FIRST = ["T", "C", "A", "G"];
const SECOND = ["T", "C", "A", "G"];
const THIRD = ["T", "C", "A", "G"];

const CELL = 40;
const LEFT = 44;
const TOP = 36;
const ROW_H = 25;

export function CodonTable() {
  const width = LEFT + 16 * CELL;
  return (
    <svg
      viewBox={`0 0 ${width} 240`}
      role="img"
      aria-label="The standard genetic code as a grid of 64 codons. Most amino acids are encoded by several codons, so a gene can be rewritten without changing the protein it builds."
    >
      <title>The genetic code is redundant</title>
      <HatchDefs id="codon-stop" color="rgba(0,0,0,0.3)" />

      {SECOND.map((base, group) => (
        <text
          key={`h-${base}`}
          className="fig-serif"
          x={LEFT + group * 4 * CELL + 2 * CELL}
          y={24}
          fontSize="11"
          fontStyle="italic"
          textAnchor="middle"
          fill={P.muted}
        >
          {base}—
        </text>
      ))}

      {FIRST.map((first, row) => (
        <g key={first}>
          <text
            className="fig-serif"
            x={LEFT - 12}
            y={TOP + row * ROW_H + 16}
            fontSize="11"
            fontStyle="italic"
            textAnchor="end"
            fill={P.muted}
          >
            {first}—
          </text>
          {SECOND.map((second, group) =>
            THIRD.map((third, tier) => {
              const codon = `${first}${second}${third}`;
              const aa = CODE[codon];
              const chem = CLASS[aa];
              const x = LEFT + (group * 4 + tier) * CELL;
              const y = TOP + row * ROW_H;
              return (
                <g key={codon}>
                  <rect
                    x={x}
                    y={y}
                    width={CELL}
                    height={ROW_H}
                    fill={FILL[chem]}
                    stroke={P.white}
                    strokeWidth="1.4"
                  />
                  <text className="fig-mono" x={x + 4} y={y + 16} fontSize="9" fill={P.ink}>
                    {codon}
                  </text>
                  <text
                    className="fig-mono"
                    x={x + CELL - 5}
                    y={y + 16.5}
                    fontSize="10"
                    fontWeight="600"
                    textAnchor="end"
                    fill={chem === "stop" ? P.muted : P.ink}
                  >
                    {aa === "*" ? "·" : aa}
                  </text>
                </g>
              );
            }),
          )}
        </g>
      ))}

      {/* Glycine: four spellings, one amino acid. */}
      <rect
        x={LEFT + 15 * CELL - 1}
        y={TOP + 3 * ROW_H - 1}
        width={4 * CELL + 2}
        height={ROW_H + 2}
        fill="none"
        stroke={P.block}
        strokeWidth="1.6"
      />
      <path
        d={`M${LEFT + 13 * CELL},${TOP + 3 * ROW_H + ROW_H + 8} L${LEFT + 13 * CELL},${TOP + 3 * ROW_H + ROW_H + 20} L${LEFT + 15 * CELL + 2 * CELL},${TOP + 3 * ROW_H + ROW_H + 20}`}
        fill="none"
        stroke={P.block}
        strokeWidth="0.9"
      />
      <text className="fig-sans" x={LEFT} y={TOP + 3 * ROW_H + ROW_H + 34} fontSize="10" fill={P.ink}>
        <tspan fill={P.block} fontWeight="600">
          Four spellings, one amino acid.
        </tspan>{" "}
        GGT, GGC, GGA and GGG all build glycine.
      </text>
      <text className="fig-sans" x={LEFT} y={TOP + 3 * ROW_H + ROW_H + 48} fontSize="10" fill={P.ink}>
        Rewrite a gene with other spellings and the DNA changes while the protein does not.
      </text>

      <g transform={`translate(0, ${TOP + 4 * ROW_H + 80})`}>
        {(
          [
            ["nonpolar", "non-polar"],
            ["polar", "polar"],
            ["acidic", "acidic"],
            ["basic", "basic"],
          ] as const
        ).map(([chem, label], i) => (
          <g key={chem} transform={`translate(${i * 112}, 0)`}>
            <rect x={LEFT} y={-7} width="9" height="9" fill={FILL[chem]} stroke={P.rule} strokeWidth="0.6" />
            <text className="fig-sans" x={LEFT + 14} y={1} fontSize="9.5" fill={P.muted}>
              {label}
            </text>
          </g>
        ))}
        <g transform="translate(448, 0)">
          <rect x={LEFT} y={-7} width="9" height="9" fill="url(#codon-stop)" stroke={P.rule} strokeWidth="0.6" />
          <text className="fig-sans" x={LEFT + 14} y={1} fontSize="9.5" fill={P.muted}>
            stop codon
          </text>
        </g>
      </g>
    </svg>
  );
}
