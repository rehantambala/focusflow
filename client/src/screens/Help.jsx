import { t } from "../lib/i18n.js"; import { Box, Screen } from "../ui/screen.jsx"; import { MADE } from "../lib/made.js";
const ROWS = [["today", "Today", "The next session, and why it was chosen"], ["notebook", "Mistake book", "Every wrong answer, until it is put right"], ["plan", "Plan", "Each day, worked backwards from the exam"], ["materials", "Materials", "Your notes, and what was made from them"], ["progress", "Progress", "What you know, counted from your answers"], ["practice", "Practice", "Due cards, mixed practice, mock test"]];
export default function Help() {
  return (<Screen title={t("Help")} note={t("What each page is for.")}><ul className="rws">{ROWS.map(([k, name, about]) => <li key={k}><a className="rw" href={`#app/${k}`}><span className="cap">{t(name)}</span><span>{t(about)}</span></a></li>)}</ul>
    <Box title={t("How questions are made and chosen")}><ul className="kp">{MADE.map(x => <li key={x}>{t(x)}</li>)}</ul></Box>
    <div className="setg"><Box title={t("Keys")}><p>{t("The space bar lifts the sheet. Keys 1, 2 and 3 choose how sure you are. Tab moves between answers, and Enter chooses. Escape closes the menu or a dialog.")}</p></Box>
      <Box title={t("If something is wrong")}><p>{t("Report a question from its result or from your mistake book. It is then left out of your sessions, mock tests and mistake book. You can undo this at the foot of the mistake book.")}</p><a className="lk" href="#help">{t("More answers")}</a></Box>
      <Box title={t("Your files")}><p>{t("Uploaded files are kept in the storage the server is set up with. Delete a file in Materials and what was made from it is removed too. Your answers to it go as well, and scores are recalculated.")}</p></Box></div></Screen>);
}
