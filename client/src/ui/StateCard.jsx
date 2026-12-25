import { t } from "../lib/i18n.js"; import { Go, Screen } from "./screen.jsx";
// What a page shows in place of its content: where, a picture, what happened, one sentence, and the one thing to do next.
const ICON = { file: <path d="M6 3h8l5 5v13H6zM14 3v5h5M12 11v6M9 14h6" />, offline: <path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M12 18h.01M4 4l16 16" />, failed: <path d="M12 8v5M12 16.5h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />, resume: <path d="M5 4l14 8-14 8z" /> };
export default function StateCard({ where, icon, title, text, action, children, ...p }) {
  return (<section className="box stc" {...p}><span className="stc-w">{where}</span>{icon && <svg viewBox="0 0 24 24" aria-hidden="true">{ICON[icon]}</svg>}<h2>{title}</h2><p>{text}</p>{children}<div className="row">{action}</div></section>);
}
// A page that could not load still says which page it is, and offers another try. The words are the app's own; the cause is never shown.
export const Failed = ({ title, head, s }) => { const off = navigator.onLine === false; return (<Screen ground="soft" title={title}><StateCard role="alert" where={title} icon={off ? "offline" : "failed"} title={off ? t("You are offline") : head || t("This page did not load")}
  text={off ? t("This page needs a connection. Nothing was changed. Try again when you are back online.") : t("Nothing was changed. Check your connection and try again.")} action={<Go onClick={s.retry}>{t("Try again")}</Go>} /></Screen>); };
