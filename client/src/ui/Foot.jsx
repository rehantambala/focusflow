// The foot of the landing page and of every public page: three groups of links, then the owner's name and the year.
import { t } from "../lib/i18n.js"; import { OWNER } from "../lib/owner.js"; import { MotionToggle } from "./ui.jsx";
const GROUPS = [["Product", [["#about/how", "How it works"], ["#help/exams", "Exams"]]], ["Trust", [["#privacy", "Privacy"], ["#terms", "Terms"], ["#security", "Security"]]], ["Help", [["#help", "Help"], ["#about", "About"], ["#help/contact", "Contact"]]]];
export default function Foot({ how }) {
  return (<footer className="foot dk"><b className="brand">FocusFlow</b><p>{t("FocusFlow supports your study. It does not replace your teachers or your textbooks.")}</p>
    <nav className="foot-g" aria-label={t("More about FocusFlow")}>{GROUPS.map(([name, links]) => <div key={name}><h2 className="ser">{t(name)}</h2><ul>{links.map(([to, words]) => <li key={to}><a className="lk" href={how && words === "How it works" ? how : to}>{t(words)}</a></li>)}</ul></div>)}</nav>
    <div className="foot-e"><p>{OWNER.name}, {new Date().getFullYear()}</p><MotionToggle /></div></footer>);
}
