import { t } from "../lib/i18n.js";
import { Box, Screen } from "../ui/screen.jsx";

function Help() {
  const Row = ({ a, b }) => <li><b>{a}</b><br />{b}</li>;
  return (<Screen ground="slate" title={t("Help")}><div className="set">
    <Box title={t("What each page is for")}><ul className="tasks"><Row a={t("Today")} b={t("The next session, and why")} /><Row a={t("Plan")} b={t("Your timetable up to the exam")} /><Row a={t("Progress")} b={t("Evidence by topic, and how well your certainty matches your answers")} /><Row a={t("Materials")} b={t("Your uploads, and what was made from them")} /><Row a={t("Practice")} b={t("Due cards, mixed practice, mock test")} /></ul></Box>
    <div className="stack" style={{ "--g": "34px" }}><Box title={t("Keys")}><p>{t("Keys 1, 2 and 3 choose how sure you are. Escape closes a dialog. Your session is saved on this device after every item, and you can leave with “Save and exit session”.")}</p></Box>
      <Box title={t("Your files")}><p>{t("Uploaded files are kept in the storage the server is set up with. Delete a file in Materials and what was made from it is removed too. Your answers to it go as well, and scores are recalculated.")}</p></Box></div></div></Screen>);
}

export default Help;
