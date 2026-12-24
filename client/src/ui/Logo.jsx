// The mark, "Lane F": the stem of the F is a road that narrows to the horizon, with a sun beside it. Beside it, the name as two words.
// The F takes --tile, which tokens.js sets for each ground: crimson on light grounds, cream on dark ones, so it is legible on both. public/favicon.svg has the same paths.
export default function Logo({ size = 40, title }) {
  return (<span className="logo">
    <svg width={size} height={size} viewBox="0 0 64 64" focusable="false" {...(title ? { role: "img" } : { "aria-hidden": true })}>{title && <title>{title}</title>}
      <path d="M12 60L18 8H54V20H26.9L27.85 32H46V43H28.7L30 60Z" fill="var(--tile,var(--crimson))" />
      <path d="M20.2 50h2.2v8h-2.2zM20.6 40h1.8v6h-1.8zM20.8 31h1.4v4.5h-1.4zM21 23h1.1v3.2H21zM21.2 16h.8v2.2h-.8z" fill="var(--dash,var(--amber))" />
      <circle cx="47" cy="53" r="7" fill="var(--amber)" />
    </svg>
    <span className="word H">Focus <span className="hl">Flow</span></span>
  </span>);
}
