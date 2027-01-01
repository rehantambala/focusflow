import { lazy, Suspense, useEffect, useReducer, useRef, useState } from "react";
import { manualScroll, pageChanged, stamp } from "./lib/nav.js";
import { api, session } from "./lib/api.js";
import { t } from "./lib/i18n.js";
import { isOn } from "./lib/methods.js"; import { ActionCtx, GroundCtx } from "./lib/hooks.js"; import { refreshBook, useBook } from "./lib/book.js";
import Session from "./screens/Session.jsx";
import { GROUND_OF } from "./theme/tokens.js";
import { Load } from "./ui/shellkit.jsx"; import { Failed, Missing } from "./ui/StateCard.jsx";
import Today from "./screens/Today.jsx";

// Screens that are opened less often are fetched after the first page is shown, so that they do not hold it back and still open at once.
const LATER = { plan: () => import("./screens/Plan.jsx"), notebook: () => import("./screens/Notebook.jsx"), materials: () => import("./screens/Materials.jsx"), progress: () => import("./screens/Progress.jsx"), practice: () => import("./screens/PracticeMenu.jsx"), length: () => import("./screens/Length.jsx"), test: () => import("./screens/Test.jsx"),
  learn: () => import("./screens/Learn.jsx"), ask: () => import("./screens/Ask.jsx"), rooms: () => import("./screens/Rooms.jsx"), settings: () => import("./screens/Settings.jsx"), help: () => import("./screens/Help.jsx"), "red-sheet": () => import("./screens/RedSheet.jsx"), methods: () => import("./screens/Methods.jsx"), check: () => import("./screens/Check.jsx") };
// A page whose code did not arrive (for example offline) says so, and is asked for again in place.
function Again({ load }) { const [Page, setPage] = useState(null); return Page ? <Page /> : <Failed s={{ retry: () => load().then(m => setPage(() => m.default), () => { /* the message stays */ }) }} />; }
const [Plan, Notebook, Materials, Progress, PracticeMenu, Length, Test, Learn, Ask, Rooms, Settings, Help, RedSheet, Methods, Check] = Object.values(LATER).map(f => lazy(() => f().catch(() => ({ default: () => <Again load={f} /> }))));
const fetchLater = () => { for (const f of Object.values(LATER)) f().catch(() => { /* asked for again when the page is opened */ }); };

const MAIN = [["today", "Today", "What to do now"], ["notebook", "Mistake book", "What to put right"], ["plan", "Plan", "Each day until the exam"], ["materials", "Materials", "Your notes, read and marked"], ["progress", "Progress", "What you know"]];
const MORE = [["practice", "Practice"], ["methods", "How methods are chosen"], ["ask", "Ask your notes"], ["learn", "Learn"], ["rooms", "Study room"], ["settings", "Settings"], ["help", "Help"]];
const TITLES = { today: "Today", length: "How long today?", plan: "Plan", progress: "Progress", materials: "Materials", learn: "Learn", ask: "Ask your notes", practice: "Practice", rooms: "Study room", settings: "Settings", help: "Help", notebook: "Mistake book", "red-sheet": "Red sheet", methods: "How methods are chosen", check: "Check what we read", session: "Practice session", test: "Mock test" };
const parse = () => location.hash.replace(/^#app\/?/, "").split("?")[0] || "today";

// The bar: the menu, the name, the mistake book with the number open, and the main action of the page. The menu fills the screen under it; the page behind is inert meanwhile.
function Bar({ route, open, setOpen, action, button }) {
  const n = useBook(), here = k => (route === k ? "page" : undefined);
  return (<header className="nbar shell" data-ground="paper"><button ref={button} type="button" className="tk" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? t("Close") : t("Menu")}</button>
    <a href="#app/today" className="brand">FocusFlow<span className="sr">{" "}{t("Today")}</span></a>
    <span className="nbar-r"><a id="book" className="tk out" href="#app/notebook" aria-current={here("notebook")} aria-label={n == null ? undefined : t("Book {n}, the number of open mistakes", { n })}>{t("Book")}{n != null && <>{" "}<i>{n}</i></>}</a>
      {action ? action.href ? <a className="tk nbar-a" href={action.href}>{action.label}</a> : <button type="button" className="tk nbar-a" onClick={action.onClick}>{action.label}</button> : route !== "today" && <a className="tk nbar-a" href="#app/today">{t("Today")}</a>}</span></header>);
}
function Menu({ route, onClose, onSignOut }) {
  const link = k => ({ href: `#app/${k}`, "aria-current": route === k ? "page" : undefined, onClick: onClose });
  return (<nav id="menu" className="menu" aria-label={t("Menu")}><ul>{MAIN.map(([k, l, about]) => <li key={k}><a {...link(k)}><span className="cap">{t(l)}</span><span className="ser">{t(about)}</span></a></li>)}</ul>
    <ul className="menu-m">{MORE.filter(([k]) => k !== "rooms" || isOn("studyMeeting")).map(([k, l]) => <li key={k}><a {...link(k)}>{t(l)}</a></li>)}<li><button type="button" onClick={() => { onClose(); onSignOut(); }}>{t("Sign out")}</button></li></ul></nav>);
}

function Frame({ route, ground, action, onSignOut, children }) {
  const [open, setOpen] = useState(false), [, redraw] = useReducer(n => n + 1, 0), u = session.user(), button = useRef();
  useEffect(() => { setOpen(false); refreshBook(); }, [route]);
  useEffect(() => { if (!open) return; const k = e => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } }; addEventListener("keydown", k); document.documentElement.dataset.menu = "1"; return () => { removeEventListener("keydown", k); delete document.documentElement.dataset.menu; }; }, [open]);
  // The first plan is made after sign-in, once there is material. Until its start date is known, each page asks for it.
  useEffect(() => { const has = u => u?.planStart && u.preferences; if (has(session.user())) return; let live = true;
    api("/me").then(d => { const now = session.user(); if (live && now && d?.user) { session.set({ ...now, planStart: d.user.planStart || now.planStart, preferences: d.user.preferences }); redraw(); } }, () => { /* the defaults hold */ }); return () => { live = false; }; }, [route]);
  return (<div className="app" data-ground={ground} data-script={["Hindi", "Telugu"].includes(u?.language) ? "indic" : undefined}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("Skip to content")}</a>
    <Bar route={route} open={open} setOpen={setOpen} action={action} button={button} />{open && <Menu route={route} onClose={() => setOpen(false)} onSignOut={onSignOut} />}
    <main id="main" className="page" data-route={route} tabIndex={-1} inert={open ? "" : undefined}>{children}</main></div>);
}

export default function Shell({ onSignOut }) {
  const [r, setR] = useState(parse()), [over, setOver] = useState(null), [action, setAction] = useState(null), at = useRef(r);
  // A change of address moves between pages under the stroke (see nav.js); the browser's own scroll restoring is replaced by nav.js, which knows when the new page is in place.
  useEffect(() => { if (!location.hash.startsWith("#app")) history.replaceState(null, "", "#app/today"); stamp(); manualScroll(true); at.current = parse(); setR(at.current);
    const h = () => { if (!location.hash.startsWith("#app")) return; const to = parse(), from = at.current; at.current = to; pageChanged(from, to, () => setR(to)); };
    addEventListener("hashchange", h); return () => { removeEventListener("hashchange", h); manualScroll(false); }; }, []);
  useEffect(() => { document.documentElement.dataset.text = localStorage.getItem("ff.text") || ""; document.documentElement.dataset.motion = localStorage.getItem("ff.motion") || ""; }, []);
  useEffect(() => { const id = setTimeout(fetchLater, 1200); return () => clearTimeout(id); }, []);
  useEffect(() => { document.title = `${t(TITLES[r] || "There is no such page")} · FocusFlow`; }, [r]);
  const V = { today: Today, length: Length, learn: Learn, ask: Ask, practice: PracticeMenu, plan: Plan, materials: Materials, progress: Progress, rooms: Rooms, settings: Settings, help: Help, notebook: Notebook, "red-sheet": RedSheet, methods: Methods, check: Check, session: Session, test: Test }[r] || Missing;
  const ground = over || GROUND_OF[r] || "paper";
  return <GroundCtx.Provider value={setOver}><ActionCtx.Provider value={setAction}><Frame route={r} ground={ground} action={action} onSignOut={onSignOut}><Suspense fallback={<Load>{t("Loading…")}</Load>}><V key={r} /></Suspense></Frame></ActionCtx.Provider></GroundCtx.Provider>;
}
