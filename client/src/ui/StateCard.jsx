import { useEffect, useRef, useState } from "react"; import { t } from "../lib/i18n.js"; import { Go, Hero } from "./screen.jsx"; import Board from "./Board.jsx";
// What a page shows in place of its content: what happened, one line, one sentence, the one thing to do next, and a drawing on the board. The drawings say nothing that the words do not.
const ON = { load: { n: .5, mark: "none", broken: true }, offline: { smear: true, mark: "none" }, missing: { n: 0, mark: "none", text: "404", size: 300, y: 380 }, ended: { draw: "key", n: 0, mark: "none" }, preparing: { fig: true, n: .42, mark: "none" }, room: { n: 0, mark: "none", text: "?", size: 380, y: 420 },
  done: { mark: "all" }, notes: { draw: "page", n: 0, mark: "none" }, book: { draw: "book", n: 0, mark: "none" }, progress: { n: .1, mark: "none" }, plan: { draw: "cal", n: 0, mark: "none" }, few: { n: .38, mark: "none" } };
export default function StateCard({ on, title, line, text, action, link, alert, children }) {
  const head = useRef(); useEffect(() => { if (alert && document.activeElement === document.body) head.current?.focus({ preventScroll: true }); }, []); // what was pressed is gone, so focus would be lost
  return (<Hero headRef={head} title={title} line={line} tone="msg" board={<Board {...ON[on]} alt="" />}><p role={alert ? "alert" : undefined}>{text}</p>{children}<div className="row">{action}{link}</div></Hero>);
}
// A page that could not load offers another try. The words are the app's own; the server's cause is never shown.
export const Failed = ({ head, s }) => { const off = navigator.onLine === false; return (<StateCard alert on={off ? "offline" : "load"} title={off ? t("You are offline") : head || t("This page did not load")} line={off ? t("This page needs a connection.") : t("Nothing was changed.")}
  text={off ? t("Nothing was changed. Try again when you are back online.") : t("Check your connection and try again.")} action={<Go className="big" onClick={s.retry}>{t("Try again")}</Go>} link={<a className="lk" href="#app/today">{t("Return to Today")}</a>} />); };
export const NoNotes = () => <StateCard on="notes" title={t("No notes yet")} line={t("Questions are made only from your own material.")} text={t("Add one chapter to begin. Its topics, cards and questions appear once it has been read.")} action={<Go className="big" href="#app/materials">{t("Hand over your notes")}</Go>} />;
export const Missing = () => <StateCard on="missing" title={t("There is no such page")} line={t("The address may be old or mistyped.")} text={t("Nothing has been deleted. Your plan, your notes and your mistake book are in the menu.")} action={<Go className="big" href="#app/today">{t("Go to Today")}</Go>} link={<a className="lk" href="#app/help">{t("Open Help")}</a>} />;
// The sign-in ended while a page was open (lib/api.js leaves the note). It stands outside the signed-in frame.
export const Ended = ({ onGo }) => (<div className="app" data-ground="paper"><header className="nbar shell"><span /><a className="brand" href="#">FocusFlow</a><span /></header><main id="main" className="page" tabIndex={-1}><StateCard alert on="ended" title={t("You have been signed out")} line={t("Your sign-in has ended.")} text={t("Your work on the server is kept. Sign in again to continue.")} action={<Go className="big" onClick={onGo}>{t("Sign in again")}</Go>} /></main></div>);
// Shown only when the wait is long enough to read it; before that the page stays still.
export function Preparing() {
  const [long, setLong] = useState(false); useEffect(() => { const id = setTimeout(() => setLong(true), 500); return () => clearTimeout(id); }, []);
  return long ? <StateCard on="preparing" title={t("Preparing your session")} line={t("Your questions are being put in order.")} text={t("You need not wait here. You can come back to it from Today.")} action={<Go className="big" href="#app/today">{t("Return to Today")}</Go>} /> : <span role="status" className="sr">{t("Preparing your session")}</span>;
}
