// A draft for the owner to review. It states what the code does today; it is not legal advice.
import { t } from "../lib/i18n.js";
export default function Privacy() {
  return (<main style={{ padding: "40px 24px", maxWidth: 720, margin: "0 auto" }}>
    <p><a className="lk" href="#">{t("Back to FocusFlow")}</a></p>
    <h1>{t("Privacy notice (draft)")}</h1>
    <p><strong>{t("This is a draft that the owner of FocusFlow has not yet reviewed.")}</strong></p>
    <h2>{t("What is kept")}</h2>
    <p>{t("Your email address, your name if you give one, a one-way hash of your password, your exam and language settings, the material you add (files or text, and the text read from them), cards, questions, answers, scores, plans, the time you study, your mistake notebook and the notes in it, your study preferences (which study methods are on, your daily goal, your rest day, the focus timer, and whether and when you want a reminder), the two choices you make when you look back at the end of a day, the small step you choose for a week, reflections and reports of questions.")}</p>
    <p>{t("So that deleting an account does not reset the daily limit on study agent calls, a short-lived abuse counter is kept for 48 hours under a one-way hash of your email address, even after the account is deleted.")}</p>
    <h2>{t("Who else receives it")}</h2>
    <p>{t("To make summaries, cards and questions, and to read pages that are pictures, the text or page images of your material are sent to Google’s Gemini service. YouTube is asked for a transcript when you add a video address. If you sign in with Google, Google learns that you did. No advertising or analytics service is used by the app.")}</p>
    <p>{t("When you ask your notes a question, the question and the passages found are sent to the same language model. The question is not stored.")}</p>
    <h2>{t("Study rooms")}</h2>
    <p>{t("Others in a room see your name, how many items you have finished and any message you send there. Messages are not stored.")}</p>
    <h2>{t("Cookies and device storage")}</h2>
    <p>{t("One cookie keeps you signed in for up to seven days. Settings and an unfinished session or test are kept in your browser.")}</p>
    <h2>{t("Your choices")}</h2>
    <p>{t("In Settings you can download your data as a JSON file, or delete your account. Deletion removes your material, cards and results from the database and the file store. Copies in backups remain until the backup is deleted.")}</p>
    <h2>{t("Not yet decided")}</h2>
    <p>{t("The owner has still to state a contact address, how long backups are kept, the legal basis for processing and any age limit.")}</p>
  </main>);
}
