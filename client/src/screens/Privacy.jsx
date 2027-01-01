// A draft for the owner to review. It states what the code does today; it is not legal advice.
import { t } from "../lib/i18n.js"; import { Screen } from "../ui/screen.jsx";
export default function Privacy() {
  return (<div className="app" data-ground="paper"><header className="nbar shell"><a className="tk" href="#">{t("Back")}</a><a className="brand" href="#">FocusFlow</a><span /></header><main id="main" className="page" tabIndex={-1}><Screen title={t("Privacy")} note={t("This is a draft that the owner of FocusFlow has not yet reviewed.")}><div className="box bdt">
    <h2 className="ser">{t("What is kept")}</h2>
    <p>{t("Your email address, your name if you give one, a one-way hash of your password, your exam and language settings, the material you add (files or text, and the text read from them), cards, questions, answers, scores, plans, the time you study, your mistake book and the notes in it, your study preferences (which study methods are on, your daily goal, your rest day, the focus timer, and whether and when you want a reminder), the two choices you make when you look back at the end of a day, the small step you choose for a week, reflections and reports of questions.")}</p>
    <p>{t("So that deleting an account does not reset the daily limit on study agent calls, a short-lived abuse counter is kept for 48 hours under a one-way hash of your email address, even after the account is deleted.")}</p>
    <h2 className="ser">{t("Who else receives it")}</h2>
    <p>{t("To make summaries, cards and questions, and to read pages that are pictures, the text or page images of your material are sent to Google’s Gemini service. YouTube is asked for a transcript when you add a video address. If you sign in with Google, Google learns that you did. No advertising or analytics service is used by the app.")}</p>
    <p>{t("When you ask your notes a question, the question and the passages found are sent to the same language model. The question is not stored.")}</p>
    <p>{t("When you type an answer to a card and ask for it to be checked, the card and your answer are sent to the same language model, unless the words already match. The answer and the verdict are kept with your other answers.")}</p>
    <h2 className="ser">{t("Study rooms")}</h2>
    <p>{t("Others in a room see your name, how many items you have finished and any message you send there. Messages are not stored.")}</p>
    <h2 className="ser">{t("Cookies and device storage")}</h2>
    <p>{t("One cookie keeps you signed in for up to seven days. Settings and an unfinished session or test are kept in your browser.")}</p>
    <h2 className="ser">{t("Your choices")}</h2>
    <p>{t("In Settings you can download your data as a JSON file, or delete your account. Deletion removes your material, cards and results from the database and the file store. Copies in backups remain until the backup is deleted.")}</p>
    <h2 className="ser">{t("Not yet decided")}</h2>
    <p>{t("The owner has still to state a contact address, how long backups are kept, the legal basis for processing and any age limit.")}</p>
  </div></Screen></main></div>);
}
