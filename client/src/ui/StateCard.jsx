import { t } from "../lib/i18n.js"; import { usePageHead } from "../lib/hooks.js"; import { Go, Screen } from "./screen.jsx";
// What a page shows in place of its content: where, a picture, what happened, one sentence, and the one thing to do next.
const ICON = { file: <path d="M6 3h8l5 5v13H6zM14 3v5h5M12 11v6M9 14h6" />, offline: <path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M12 18h.01M4 4l16 16" />, failed: <path d="M12 8v5M12 16.5h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />, resume: <path d="M5 4l14 8-14 8z" /> };
// The drawings use the shapes of the landing page, the tab icons and the evening sky, in the colours of the ground they stand on.
const LINE = { stroke: "currentColor", strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" }, PAPER = "var(--surface,var(--ground))", LIT = "var(--hl)";
const sheet = <><rect x="28" y="40" width="150" height="138" {...LINE} fill={PAPER} /><path d="M28 40h150v34H28z" {...LINE} fill={LIT} /><path d="M66 26v26M140 26v26" {...LINE} fill="none" /></>;
const ART = {
  passed: <>{sheet}<path d="M62 126l24 24 52-52" {...LINE} fill="none" /><path d="M212 178V60" {...LINE} /><path d="M212 62h-46l12 18-12 18h46z" {...LINE} fill={LIT} /></>,
  late: <><path d="M132 26a66 66 0 1 0 60 92 54 54 0 1 1-60-92z" {...LINE} fill={LIT} /><path d="M196 34l6 14 14 6-14 6-6 14-6-14-14-6 14-6zM40 40l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill={LIT} /><path d="M12 190a18 18 0 0 1 36 0 18 18 0 0 1 36 0 18 18 0 0 1 36 0 18 18 0 0 1 36 0 18 18 0 0 1 36 0 18 18 0 0 1 36 0" {...LINE} fill="var(--scallop)" /></>,
  plan: <>{sheet}<path d="M54 104h22M92 104h22M130 104h22M54 134h22M92 134h22" {...LINE} fill="none" /><path d="M136 180l8-28 60-60 20 20-60 60z" {...LINE} fill={LIT} /><path d="M144 152l20 20" {...LINE} /></>,
  progress: <><path d="M24 178h192" {...LINE} /><path d="M40 178v-40h32v40M92 178v-74h32v74M144 178V72h32v106" {...LINE} fill={PAPER} strokeDasharray="1 14" /><circle cx="190" cy="52" r="32" {...LINE} fill={LIT} /><path d="M190 34v18l12 8" {...LINE} fill="none" /></>,
};
// With `art` it is the page itself, or the main part of one: a large headline, the drawing beside it, and at most one link (`link`) after the action. `as` is h1 where the page has no title of its own.
export default function StateCard({ where, icon, art, as: Head = "h2", flag, title, text, action, link, children, className = "", ...p }) {
  const head = usePageHead();
  if (art) return (<section className={`sts ${Head === "h1" ? "sts-full " : ""}${className}`.trim()} {...p}><div className="sts-m">{flag}<Head ref={Head === "h1" ? head : undefined} tabIndex={Head === "h1" ? -1 : undefined} className="cap h1">{title}</Head><p className="sub">{text}</p>{children}
    <div className="row"><div className="tk-wrap">{action}</div>{link}</div></div><svg viewBox="0 0 240 200" aria-hidden="true" focusable="false">{ART[art]}</svg></section>);
  return (<section className={`box stc ${className}`.trim()} {...p}><span className="stc-w">{where}</span>{icon && <svg viewBox="0 0 24 24" aria-hidden="true">{ICON[icon]}</svg>}<h2>{title}</h2><p>{text}</p>{children}{action && <div className="row">{action}</div>}</section>);
}
// A page that could not load still says which page it is, and offers another try. The words are the app's own; the cause is never shown.
export const Failed = ({ title, head, s }) => { const off = navigator.onLine === false; return (<Screen title={title}><StateCard role="alert" where={title} icon={off ? "offline" : "failed"} title={off ? t("You are offline") : head || t("This page did not load")}
  text={off ? t("This page needs a connection. Nothing was changed. Try again when you are back online.") : t("Nothing was changed. Check your connection and try again.")} action={<Go onClick={s.retry}>{t("Try again")}</Go>} /></Screen>); };
