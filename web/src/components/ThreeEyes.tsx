import { cx, MARK_LEFT, MARK_RIGHT, MARK_TOP } from "./ui";

/**
 * The brand mark drawn large and pulled slightly apart, each segment labelled as one of the three readings:
 * left = aptitude, right = domain, top = interview (the third eye, marked with the kumkum dot).
 * Static SVG, so it renders on the server and needs no script.
 */
export default function ThreeEyes({ className }: { className?: string }) {
  const seg = "fill-black stroke-black";
  return (
    <svg viewBox="420 40 1084 900" className={cx("h-auto w-full", className)} role="img" aria-labelledby="three-eyes-title">
      <title id="three-eyes-title">The TRINETRA mark: three segments for aptitude, domain and interview</title>
      <g strokeLinejoin="round" strokeWidth="14">
        <path d={MARK_TOP} className={seg} transform="translate(0 -26)" />
        <path d={MARK_LEFT} className={seg} transform="translate(-22 14)" />
        <path d={MARK_RIGHT} className={seg} transform="translate(22 14)" />
      </g>
      <g className="fill-current text-ink" fontFamily="var(--font-display-face), system-ui, sans-serif" textAnchor="middle">
        <circle cx="962" cy="58" r="12" className="fill-kumkum" />
        <text x="962" y="122" fontSize="52" fontWeight="500" className="fill-ink">
          Interview
        </text>
        <text x="560" y="876" fontSize="52" fontWeight="500" className="fill-ink">
          Aptitude
        </text>
        <text x="1364" y="876" fontSize="52" fontWeight="500" className="fill-ink">
          Domain
        </text>
      </g>
      <g fontFamily="var(--font-body), system-ui, sans-serif" textAnchor="middle" fontSize="36" className="fill-muted">
        <text x="962" y="170">How you come across</text>
        <text x="560" y="924">How you think</text>
        <text x="1364" y="924">What you know</text>
      </g>
    </svg>
  );
}
