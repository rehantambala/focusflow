import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { isOn } from "../lib/methods.js"; import { useAsync } from "../lib/hooks.js"; import { Failed, Load } from "../ui/shellkit.jsx"; import { kindName, linkFor, names } from "../lib/chosen.js"; import { Go, Screen } from "../ui/screen.jsx"; import StateCard from "../ui/StateCard.jsx"; import { savedTest } from "./Test.jsx";

// A choice that has nothing in it is shown, says why, and is not a link.
const Line = ({ href, head, text, count, off }) => { const inner = <><h2 className="cap">{head}</h2><p>{text}</p><b className="ser">{count}</b></>; return <li>{off ? <div className="rw" data-off>{inner}</div> : <a className="rw" href={href}>{inner}</a>}</li>; };
export default function PracticeMenu() {
  const s = useAsync(() => api("/session?minutes=25"), []), book = useAsync(() => api("/mistakes?status=open"), []), day = useAsync(() => api("/today"), []), tst = savedTest();
  if (s.loading) return <Load>{t("Loading practice…")}</Load>; if (s.error) return <Failed s={s} />;
  const { recall, mixed, dueCount } = s.data, open = book.data?.counts.open, none = t("No cards are due right now");
  const idle = !dueCount && !mixed.length && !open && !tst; if (idle && (book.loading || day.loading)) return <Load>{t("Loading practice…")}</Load>;
  // Only when there is no file at all: with one, a mock test can still be taken.
  if (idle && !book.error && day.data?.decks?.length === 0) return <StateCard on="few" title={t("Nothing to practise yet")} line={t("Practice is made from your own notes.")} text={t("Due cards, mixed questions, a mock test and your mistakes appear here once a file has been read.")} action={<Go className="big" href="#app/materials">{t("Add study material")}</Go>} />;
  const chosen = day.data?.chosen, min = n => t("{n} min", { n });
  // A line is shown while its method is on (Methods); the first, the second and the mock test always are.
  const rows = [
    [chosen?.ids.length > 0, { head: t("Chosen for you"), href: chosen && linkFor(chosen, { due: dueCount }), text: chosen && [names(chosen).join(", "), kindName(chosen)].filter(Boolean).join(". "), count: chosen && min(chosen.minutes) }],
    [true, { head: t("Due cards"), off: !dueCount, href: "#app/session?mode=recall&minutes=25", text: dueCount ? tn(dueCount, "{n} card due", "{n} cards due") : none, count: dueCount > 0 && min(Math.max(1, Math.round(recall.length * .8))) }],
    ["mixedPractice", { head: t("Mixed"), off: !mixed.length, href: "#app/session?mode=mixed&minutes=25", text: mixed.length ? tn(mixed.length, "{n} question from different topics", "{n} questions from different topics") : t("Add study material to create questions"), count: mixed.length > 0 && min(mixed.length * 2) }],
    [true, { head: t("Mock test"), href: "#app/test", text: tst ? t("Up to 10 questions from your material, each with a certainty level. A paper is waiting for you to resume.") : t("Up to 10 questions from your material, each with a certainty level. A practice simulation, not an exam replica.") }],
    ["redSheet", { head: t("Red sheet"), off: !dueCount, href: "#app/red-sheet", text: dueCount ? t("Cards with the answer hidden. Think, lift the sheet, then say how you did.") : none }],
    ["notebook", { head: t("Mistakes"), off: !open, href: "#app/session?only=mistakes", text: book.loading ? t("Loading your mistake book…") : book.error ? t("Your mistake book could not be loaded.") : open ? t("Only the answers you got wrong. Right twice in a row clears one.") : t("No mistakes are open."), count: open > 0 && t("{n} open", { n: open }) }],
  ];
  return (<Screen title={t("Practice")} method="practice" note={t("Today’s method is chosen already. These are here when you want one yourself.")}><ul className="rws">{rows.filter(x => x[0] === true || isOn(x[0])).map(([, row]) => <Line key={row.head} {...row} />)}</ul></Screen>);
}
