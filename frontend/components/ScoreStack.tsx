export type ScoreItem = {
  label: string;
  value: number;
  display: string;
  tone?: "ink" | "block" | "review" | "pass";
  marks?: number[];
};

/**
 * Four scores beside the verdict, each on the bar it is judged against. Kept
 * as markup rather than a plate so it can sit inside the verdict band without
 * pushing the verdict down the page.
 */
export function ScoreStack({ items }: { items: ScoreItem[] }) {
  return (
    <dl className="scorestack">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(1, item.value));
        return (
          <div key={item.label} className="score-row">
            <dt>{item.label}</dt>
            <dd className="score-track">
              <span
                className={`score-fill score-fill--${item.tone ?? "ink"}`}
                style={{ width: `${pct * 100}%` }}
              />
              {(item.marks ?? []).map((mark) => (
                <span key={mark} className="score-mark" style={{ left: `${mark * 100}%` }} />
              ))}
            </dd>
            <dd className="score-value">{item.display}</dd>
          </div>
        );
      })}
    </dl>
  );
}
