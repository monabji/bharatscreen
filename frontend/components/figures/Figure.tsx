import type { ReactNode } from "react";

/**
 * A numbered plate with a caption. The number is explicit rather than
 * automatic so cross-page references stay stable between static builds.
 */
export function Figure({
  number,
  caption,
  children,
  className = "",
  frame = "none",
  source,
}: {
  number: number | string;
  caption: ReactNode;
  children: ReactNode;
  className?: string;
  frame?: "none" | "rule" | "wash";
  source?: string;
}) {
  return (
    <figure className={`fig ${className}`}>
      <div className="fig-body">
        <div className={frame === "rule" ? "fig-frame" : frame === "wash" ? "fig-wash" : undefined}>
          {children}
        </div>
        <figcaption className="figcaption">
          <b>
            Figure <span className="fignum">{number}</span>.
          </b>{" "}
          {caption}
          {source ? <span className="ml-1 text-faint">Source: {source}</span> : null}
        </figcaption>
      </div>
    </figure>
  );
}
