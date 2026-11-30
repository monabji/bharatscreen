import type { Orf } from "@/lib/types";
import { P, Axes, lin } from "./plot";

/**
 * Which segment drove the verdict. Length against function score, so a reader
 * can see at once that the long ORF is the one with signal, and that the
 * scoring cap is a real boundary rather than a footnote.
 */
export function OrfProfile({ orfs }: { orfs: Orf[] }) {
  const scored = orfs.filter((orf) => typeof orf.toxinScore === "number");
  if (!scored.length) return null;

  const maxLen = Math.max(120, ...scored.map((orf) => orf.lengthAa)) * 1.12;
  const W = 760;
  const H = 330;
  const M = { l: 74, r: 30, t: 26, b: 78 };
  const PW = W - M.l - M.r;
  const PH = H - M.t - M.b;

  const xOf = lin([0, maxLen], [M.l, M.l + PW]);
  const yOf = lin([0, 1], [M.t + PH, M.t]);

  const top = [...scored].sort((a, b) => (b.toxinScore ?? 0) - (a.toxinScore ?? 0))[0];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Each of the ${scored.length} scored protein segments plotted by length in amino acids and toxin-like function score. The strongest signal is ${top.id} at ${top.lengthAa} amino acids scoring ${(top.toxinScore ?? 0).toFixed(2)}.`}
    >
      <title>Which segment carries the signal</title>

      <rect
        x={M.l}
        y={yOf(1)}
        width={PW}
        height={yOf(0.7) - yOf(1)}
        fill={P.block}
        opacity="0.06"
      />
      <rect
        x={M.l}
        y={yOf(0.7)}
        width={PW}
        height={yOf(0.3) - yOf(0.7)}
        fill={P.review}
        opacity="0.06"
      />

      <text className="fig-serif" x={M.l + PW - 6} y={yOf(0.85) + 4} fontSize="11.5" textAnchor="end" fill={P.block}>
        block range
      </text>
      <text className="fig-serif" x={M.l + PW - 6} y={yOf(0.5) + 4} fontSize="11.5" textAnchor="end" fill={P.review}>
        review range
      </text>

      <Axes
        x0={M.l}
        x1={M.l + PW}
        y0={M.t}
        y1={M.t + PH}
        xTicks={[0, 100, 200, 300, 400]
          .filter((v) => v <= maxLen)
          .map((v) => ({ at: xOf(v), label: String(v) }))}
        yTicks={[0, 0.3, 0.7, 1].map((v) => ({ at: yOf(v), label: v.toFixed(1) }))}
        xTitle="protein length (amino acids)"
        yTitle="toxin-like function score"
        gridY
      />

      {maxLen > 380 ? (
        <g>
          <line
            x1={xOf(400)}
            x2={xOf(400)}
            y1={M.t}
            y2={M.t + PH}
            stroke={P.ruleStrong}
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <text className="fig-serif" x={xOf(400) - 5} y={M.t + 14} fontSize="10.5" textAnchor="end" fill={P.muted}>
            400 aa cap: left unscored
          </text>
        </g>
      ) : null}

      {scored.map((orf) => {
        const score = orf.toxinScore ?? 0;
        const tone = score >= 0.7 ? P.block : score >= 0.3 ? P.review : P.inkSoft;
        return (
          <g key={orf.id}>
            <circle
              cx={xOf(orf.lengthAa)}
              cy={yOf(score)}
              r="5"
              fill={tone}
              fillOpacity={score >= 0.3 ? 0.9 : 0.55}
              stroke={P.white}
              strokeWidth="1.2"
            />
            <text
              className="fig-mono"
              x={xOf(orf.lengthAa) + 9}
              y={yOf(score) + 4}
              fontSize="9.5"
              fill={P.inkSoft}
            >
              {orf.id} · {orf.lengthAa} aa
            </text>
          </g>
        );
      })}

      <text className="fig-sans" x={M.l} y={M.t + PH + 56} fontSize="10" fill={P.muted}>
        One mark per reported ORF. The position on the horizontal axis is not a judgement; only the
        vertical axis decides.
      </text>
    </svg>
  );
}
