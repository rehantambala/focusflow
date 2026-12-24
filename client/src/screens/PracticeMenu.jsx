import { api } from "../lib/api.js"; import { t, tn } from "../lib/i18n.js"; import { isOn } from "../lib/methods.js"; import { useAsync } from "../lib/hooks.js"; import { Failed, Load } from "../ui/shellkit.jsx"; import { Chip, Screen } from "../ui/screen.jsx"; import { savedTest } from "./Test.jsx";

// A choice that has nothing in it is shown, says why, and is not a link.
const Tile = ({ href, n, head, text, off }) => { const inner = <><b className="tile-n" aria-hidden="true">{n}</b><h2>{head}</h2><p>{text}</p></>;
  return off ? <div className="tile" data-off>{inner}</div> : <a className="tile" href={href}>{inner}<span className="tile-go" aria-hidden="true">{t("Start")}<i>{"→"}</i></span></a>; };
export default function PracticeMenu() {
  const s = useAsync(() => api("/session?minutes=25"), []), book = useAsync(() => api("/mistakes?status=open"), []), tst = savedTest();
  if (s.loading) return <Load>{t("Loading practice…")}</Load>; if (s.error) return <Failed title={t("Practice")} s={s} />;
  const { recall, mixed, dueCount } = s.data, open = book.data?.counts.open, none = t("No cards are due right now");
  // A tile is shown while its method is on (Methods); the first and the mock test always are.
  const tiles = [
    [true, { head: t("Review due cards"), off: !dueCount, href: "#app/session?mode=recall&minutes=25", text: dueCount ? tn(dueCount, "{n} concept due, about {minutes} min", "{n} concepts due, about {minutes} min", { minutes: Math.max(1, Math.round(recall.length * .8)) }) : none }],
    ["mixedPractice", { head: t("Mixed practice"), off: !mixed.length, href: "#app/session?mode=mixed&minutes=25", text: mixed.length ? tn(mixed.length, "{n} question, about {minutes} min", "{n} questions, about {minutes} min", { minutes: mixed.length * 2 }) : t("Add study material to create questions") }],
    [true, { head: t("Mock test"), href: "#app/test", text: tst ? t("Up to 10 questions from your material, each with a certainty level. A paper is waiting for you to resume.") : t("Up to 10 questions from your material, each with a certainty level. A practice simulation, not an exam replica.") }],
    ["redSheet", { head: t("Red sheet"), off: !dueCount, href: "#app/red-sheet", text: dueCount ? t("Cards with the answer hidden. Think, lift the sheet, then say how you did.") : none }],
    ["notebook", { head: t("Redo mistakes"), off: !open, href: "#app/session?only=mistakes", text: book.loading ? t("Loading your notebook…") : book.error ? t("Your notebook could not be loaded.") : open ? tn(open, "{n} question you got wrong is open. Right twice in a row clears it.", "{n} questions you got wrong are open. Right twice in a row clears them.") : t("No mistakes are open.") }],
  ];
  return (<Screen ground="crimson" title={t("Practice")} method="practice" chips={<Chip tone="cream">{t("Each one asks for your answer and your certainty")}</Chip>}><div className="tiles">
    {tiles.filter(x => x[0] === true || isOn(x[0])).map(([, tile], i) => <Tile key={tile.head} n={i + 1} {...tile} />)}
  </div></Screen>);
}
