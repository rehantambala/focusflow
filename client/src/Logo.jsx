// A ticket tile with a notch on each side, a letter F and an amber marker stroke. The wordmark highlights "Flow".
// Colours come from --tile and --on-tile, set for each ground in tokens.js.
export default function Logo({ size = 40, word = true }) {
  return (<span className="logo">
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M6 4 H42 a2 2 0 0 1 2 2 V20 a4 4 0 0 0 0 8 V42 a2 2 0 0 1 -2 2 H6 a2 2 0 0 1 -2 -2 V28 a4 4 0 0 0 0 -8 V6 a2 2 0 0 1 2 -2 Z" fill="var(--tile,#B21236)" />
      <path d="M13 36 L36 32 L37 38 L14 42 Z" fill="#FEB914" />
      <rect x="16" y="11" width="6" height="26" rx="1" fill="var(--on-tile,#FBFAF4)" /><rect x="16" y="11" width="18" height="6" rx="1" fill="var(--on-tile,#FBFAF4)" /><rect x="16" y="22" width="13" height="5" rx="1" fill="var(--on-tile,#FBFAF4)" />
    </svg>
    {word && <span className="word H">Focus<span className="hl">Flow</span></span>}
  </span>);
}
