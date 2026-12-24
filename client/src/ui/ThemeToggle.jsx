// Turns the evening theme on or off. The icon shows the theme in use: a sun by day, a moon in the evening.
import { t } from "../lib/i18n.js"; import { setPref, useEveningState } from "../theme/theme.js";

export default function ThemeToggle() {
  const evening = useEveningState();
  return (<button type="button" className="theme-toggle" aria-label={evening ? t("Switch to daytime theme") : t("Switch to evening theme")} data-icon={evening ? "moon" : "sun"} onClick={e => setPref("ff.evening", evening ? "off" : "on", e)}>
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" focusable="false">{evening ? <path d="M15 3 A8.5 8.5 0 1 0 19 15 A7 7 0 0 1 15 3 Z" fill="currentColor" />
      : <><circle cx="11" cy="11" r="4.5" fill="currentColor" /><path d="M11 1V4M11 18V21M1 11H4M18 11H21M4 4L6 6M16 16L18 18M18 4L16 6M6 16L4 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>}</svg></button>);
}
