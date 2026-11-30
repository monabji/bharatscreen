import { P, HatchDefs } from "./plot";

const INSIDE = [
  "BSL-1 and BSL-2 demonstration fragments",
  "Short toxin domains, all under 300 amino acids",
  "Public accessions from NCBI Nucleotide and UniProt",
  `${286} records, hashed and versioned in the manifest`,
];

const OUTSIDE = [
  "Full select-agent genomes",
  "Full holotoxins",
  "BSL-3 and BSL-4 organisms",
  "Unpublished or live sequences",
];

export function ScopeMap() {
  return (
    <svg
      viewBox="0 0 860 292"
      role="img"
      aria-label="The reference set contains only public, non-hazardous fragments: short toxin domains, BSL-1 and BSL-2 demonstration sequences. It contains no full select-agent genomes, no full holotoxins, no BSL-3 or BSL-4 organisms and no unpublished sequences."
    >
      <title>What is inside the reference set, and what is deliberately absent</title>
      <HatchDefs id="scope-out" color="rgba(0,0,0,0.18)" />

      <text className="fig-sans" x={0} y={10} fontSize="11" fontWeight="600" fill={P.ink}>
        In the reference set
      </text>
      <line x1={0} x2={396} y1={22} y2={22} stroke={P.rule} strokeWidth="0.8" />

      {INSIDE.map((item, i) => (
        <g key={item} transform={`translate(0, ${44 + i * 30})`}>
          <rect x={0} y={-8} width="9" height="9" fill={P.pass} opacity="0.8" />
          <text className="fig-sans" x={18} y={0} fontSize="10.5" fill={P.inkSoft}>
            {item}
          </text>
        </g>
      ))}

      <text className="fig-sans" x={450} y={10} fontSize="11" fontWeight="600" fill={P.ink}>
        Deliberately absent
      </text>
      <line x1={450} x2={846} y1={22} y2={22} stroke={P.rule} strokeWidth="0.8" />

      <rect x={450} y={30} width={396} height={112} fill="url(#scope-out)" />

      {OUTSIDE.map((item, i) => (
        <g key={item} transform={`translate(462, ${44 + i * 28})`}>
          <text className="fig-sans" x={0} y={0} fontSize="10.5" fill={P.inkSoft}>
            {item}
          </text>
        </g>
      ))}

      <line x1={0} x2={846} y1={168} y2={168} stroke={P.rule} strokeWidth="0.8" />

      <text className="fig-serif" x={0} y={192} fontSize="11" fill={P.ink}>
        A screen is only as honest as its stated coverage.
      </text>
      <text className="fig-sans" x={0} y={212} fontSize="9.5" fill={P.muted}>
        Obex refuses requests for design, optimization, recoding, synthesis, cloning, expression or
        culturing guidance. It accepts FASTA and returns a report.
      </text>
      <text className="fig-sans" x={0} y={228} fontSize="9.5" fill={P.muted}>
        A missing family in this set is a known limit, not a hidden one: family hold-out AUROC is
        0.70, so an unfamiliar toxin can still be missed.
      </text>
      <text className="fig-sans" x={0} y={252} fontSize="9.5" fill={P.muted}>
        Inputs are stored under a random job ID for 30 days. Logs keep job IDs, stage names, lengths
        and hashes; never sequence content.
      </text>
    </svg>
  );
}
