import { t } from "../lib/i18n.js";
import { Title } from "../ui/shellkit.jsx";

function Help() {
  const Row = ({ a, b }) => <li className="member" style={{ alignItems: "baseline" }}><span className="N" style={{ fontSize: "1.5rem" }}>{a}</span><span style={{ textAlign: "right" }}>{b}</span></li>;
  return (<div className="cols" style={{ "--a": "5fr", "--b": "6fr", "--gap": "80px" }}><section><Title m={44} x={96}>{t("Help")}</Title></section><section className="stack" style={{ "--g": "26px", paddingTop: 8 }}>
    <div><h2 className="lab acc">{t("What each page is for")}</h2><ul className="rule"><Row a={t("Today")} b={t("The next session, and why")} /><Row a={t("Plan")} b={t("Your timetable up to the exam")} /><Row a={t("Progress")} b={t("Evidence by topic, and how well your certainty matches your answers")} /><Row a={t("Materials")} b={t("Your uploads, and what was made from them")} /><Row a={t("Practice")} b={t("Due cards, mixed practice, mock test")} /></ul></div>
    <div><h2 className="lab acc">{t("Keys")}</h2><p>{t("Keys 1, 2 and 3 choose how sure you are. Escape closes a dialog. Your session is saved on this device after every item, and you can leave with “Save and exit session”.")}</p></div>
    <div><h2 className="lab acc">{t("Your files")}</h2><p>{t("Uploaded files are kept in the storage the server is set up with. Delete a file in Materials and what was made from it is removed too. Your answers to it go as well, and scores are recalculated.")}</p></div></section></div>);
}

export default Help;
