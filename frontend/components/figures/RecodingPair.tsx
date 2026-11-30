import recoding from "@/public/data/recoding.json";
import { P } from "./plot";

const WINDOW = 12;
const codons = recoding.codons as [string, string][];
const protein = recoding.protein as string[];
const changed = recoding.changed as string;

const LEFT = 96;
const CELL = 58;
const BX = 24;
const BW = 780;

export function RecodingPair() {
  const window = codons.slice(0, WINDOW);
  const changedInWindow = window.filter(([a, b]) => a !== b).length;

  return (
    <svg
      viewBox="0 0 900 318"
      role="img"
      aria-label={`A recoded gene pair. ${recoding.basesChanged} of ${recoding.lengthNt} DNA bases differ, leaving ${recoding.dnaIdentityPct} percent DNA identity, yet all ${recoding.proteinLength} amino acids are unchanged. The first ${WINDOW} codons are shown, of which ${changedInWindow} are written differently but translate to the same amino acids.`}
    >
      <title>One protein, two spellings</title>

      {/* Position of every changed base. */}
      <text className="fig-sans" x={BX} y={12} fontSize="9.5" fill={P.muted}>
        every base of {recoding.lengthNt.toLocaleString()} nt
      </text>
      <rect x={BX} y={20} width={BW} height={11} fill={P.wash} stroke={P.rule} strokeWidth="0.6" />
      {[...changed].map((flag, index) =>
        flag === "1" ? (
          <rect
            key={index}
            x={BX + (index / changed.length) * BW}
            y={20}
            width={Math.max(0.9, BW / changed.length)}
            height={11}
            fill={P.block}
            opacity="0.85"
          />
        ) : null,
      )}
      {[0, 100, 200, 300, 400, 500, 600, 700, 780].map((nt) => (
        <g key={nt}>
          <line
            x1={BX + (nt / recoding.lengthNt) * BW}
            x2={BX + (nt / recoding.lengthNt) * BW}
            y1={31}
            y2={36}
            stroke={P.ruleStrong}
            strokeWidth="0.8"
          />
          <text
            className="fig-serif"
            x={BX + (nt / recoding.lengthNt) * BW}
            y={47}
            fontSize="9.5"
            textAnchor="middle"
            fill={P.muted}
          >
            {nt}
          </text>
        </g>
      ))}
      <text className="fig-sans" x={BX + BW + 8} y={30} fontSize="9" fill={P.block}>
        differs
      </text>

      {/* Codon alignment. */}
      {window.map(([parent, child], i) => {
        const x = LEFT + i * CELL;
        const diff = parent !== child;
        return (
          <g key={`${parent}-${i}`}>
            {diff ? (
              <rect
                x={x - 4}
                y={72}
                width={CELL - 8}
                height={70}
                fill={P.block}
                opacity="0.06"
              />
            ) : null}
            <text
              className="fig-mono"
              x={x + (CELL - 8) / 2 - 4}
              y={90}
              fontSize="11"
              letterSpacing="0.06em"
              textAnchor="middle"
              fill={diff ? P.block : P.ink}
              fontWeight={diff ? 600 : 400}
            >
              {parent}
            </text>
            <text
              className="fig-mono"
              x={x + (CELL - 8) / 2 - 4}
              y={112}
              fontSize="11"
              letterSpacing="0.06em"
              textAnchor="middle"
              fill={diff ? P.block : P.ink}
              fontWeight={diff ? 600 : 400}
            >
              {child}
            </text>
            <line
              x1={x - 4}
              x2={x + CELL - 12}
              y1={122}
              y2={122}
              stroke={P.rule}
              strokeWidth="0.7"
            />
            <text
              className="fig-mono"
              x={x + (CELL - 8) / 2 - 4}
              y={140}
              fontSize="11"
              fontWeight="600"
              textAnchor="middle"
              fill={P.pass}
            >
              {protein[i] ?? "·"}
            </text>
          </g>
        );
      })}

      <text className="fig-sans" x={0} y={90} fontSize="9.5" fill={P.muted}>
        reference
      </text>
      <text className="fig-sans" x={0} y={112} fontSize="9.5" fill={P.muted}>
        recoded
      </text>
      <text className="fig-sans" x={0} y={140} fontSize="9.5" fill={P.muted}>
        protein
      </text>
      <text className="fig-sans" x={0} y={158} fontSize="8" fill={P.faint}>
        codon
      </text>

      {/* Two identities, side by side on the same scale. */}
      {[
        {
          y: 196,
          label: "DNA identity",
          value: recoding.dnaIdentityPct,
          note: `${recoding.basesChanged} bases changed`,
          fill: P.inkSoft,
          threshold: true,
        },
        {
          y: 246,
          label: "Protein identity",
          value: 100,
          note: `${recoding.aminoAcidsChanged} of ${recoding.proteinLength} amino acids changed`,
          fill: P.pass,
          threshold: false,
        },
      ].map((row) => (
        <g key={row.label}>
          <text className="fig-sans" x={0} y={row.y + 4} fontSize="9.5" fill={P.ink}>
            {row.label}
          </text>
          <rect
            x={LEFT}
            y={row.y - 6}
            width={610}
            height={14}
            fill={P.white}
            stroke={P.rule}
            strokeWidth="0.7"
          />
          <rect
            x={LEFT}
            y={row.y - 6}
            width={(row.value / 100) * 610}
            height={14}
            fill={row.fill}
            opacity="0.9"
          />
          <text
            className="fig-serif"
            x={LEFT + 618}
            y={row.y + 5}
            fontSize="12"
            fill={P.ink}
          >
            {row.value.toFixed(1)}%
          </text>
          <text className="fig-sans" x={LEFT} y={row.y + 22} fontSize="9" fill={P.muted}>
            {row.note}
          </text>
        </g>
      ))}

      <line
        x1={LEFT + 0.7 * 610}
        x2={LEFT + 0.7 * 610}
        y1={184}
        y2={214}
        stroke={P.ruleStrong}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <text
        className="fig-serif"
        x={LEFT + 0.7 * 610 + 4}
        y={182}
        fontSize="9.5"
        fill={P.inkSoft}
      >
        70% rule
      </text>
      <text className="fig-sans" x={LEFT + 0.7 * 610 + 7} y={212} fontSize="9" fill={P.muted}>
        a DNA lookup passes this gene
      </text>

      <text className="fig-sans" x={0} y={300} fontSize="9.5" fill={P.muted}>
        {changedInWindow} of the first {WINDOW} codons are written differently and every one of
        them still builds the same amino acid.
      </text>
    </svg>
  );
}
