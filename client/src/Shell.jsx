import { lazy, Suspense, useEffect, useReducer, useRef, useState } from "react";
import { manualScroll, pageChanged, stamp } from "./lib/nav.js";
import ThemeToggle from "./ui/ThemeToggle.jsx";
import { api, session } from "./lib/api.js";
import { t, tn } from "./lib/i18n.js";
import { isOn } from "./lib/methods.js"; import { GroundCtx } from "./lib/hooks.js"; import { useNow, viewNow } from "./lib/now.js";
import Logo from "./ui/Logo.jsx";
import Session from "./screens/Session.jsx";
import Test from "./screens/Test.jsx";
import { GROUND_OF } from "./theme/tokens.js";
import { examFlag } from "./lib/dates.js";
import { travelled } from "./lib/road.js";
import { Load } from "./ui/shellkit.jsx";
import Today from "./screens/Today.jsx";
import Length from "./screens/Length.jsx";
import Plan from "./screens/Plan.jsx";
import Materials from "./screens/Materials.jsx";
import Progress from "./screens/Progress.jsx";
import Notebook from "./screens/Notebook.jsx";
import PracticeMenu from "./screens/PracticeMenu.jsx";

// Screens that are opened less often are fetched after the first page is shown, so that they do not hold it back and still open at once.
const LATER = { learn: () => import("./screens/Learn.jsx"), ask: () => import("./screens/Ask.jsx"), rooms: () => import("./screens/Rooms.jsx"), settings: () => import("./screens/Settings.jsx"), help: () => import("./screens/Help.jsx"), "red-sheet": () => import("./screens/RedSheet.jsx"), methods: () => import("./screens/Methods.jsx") };
const [Learn, Ask, Rooms, Settings, Help, RedSheet, Methods] = Object.values(LATER).map(f => lazy(f));
const fetchLater = () => { for (const f of Object.values(LATER)) f().catch(() => { /* asked for again when the page is opened */ }); };

const NAV = [["today", "Today"], ["plan", "Plan"], ["progress", "Progress"], ["materials", "Materials"]];
const MENU = [["learn", "Learn"], ["practice", "Practice"], ["red-sheet", "Red sheet"], ["notebook", "Notebook"], ["materials", "Materials"], ["methods", "Methods"], ["rooms", "Rooms"], ["settings", "Settings"], ["help", "Help"]];
const TITLES = { today: "Today", length: "How long today?", plan: "Plan", progress: "Progress", materials: "Materials", learn: "Learn", ask: "Ask your notes", practice: "Practice", rooms: "Rooms", settings: "Settings", help: "Help", notebook: "Notebook", "red-sheet": "Red sheet", methods: "Methods", session: "Practice session", test: "Mock test" };
const parse = () => location.hash.replace(/^#app\/?/, "").split("?")[0] || "today";

// The menu. Close, Escape and a press outside it return the focus to the button that opened it; a link moves on to its page instead.
function MenuSheet({ open, onClose, route, onSignOut }) {
  const ref = useRef(), from = useRef();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) { from.current = document.activeElement; d.showModal(); } if (!open && d.open) d.close(); }, [open]);
  const back = () => { ref.current?.close(); onClose(); from.current?.focus?.(); };
  const outside = e => { const b = ref.current.getBoundingClientRect(); return e.target === ref.current && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  return (<dialog ref={ref} className="sheet" aria-label={t("Menu")} onCancel={e => { e.preventDefault(); back(); }} onClick={e => { if (outside(e)) back(); }}>
    <div className="sheet-h"><span className="lab">{t("Menu")}</span><button type="button" className="lk" onClick={back}>{t("Close")}</button></div>
    <nav aria-label={t("More pages")} className="ops">{MENU.filter(([k]) => k !== "rooms" || isOn("studyMeeting")).map(([k, l]) => <a key={k} href={`#app/${k}`} aria-current={route === k ? "page" : undefined} onClick={onClose}>{t(l)}</a>)}</nav>
    <button type="button" className="lk sheet-out" onClick={() => { onClose(); onSignOut(); }}>{t("Sign out")}</button></dialog>);
}

// Line drawings for the tabs and the Menu button, 24 by 24.
const ICON = { today: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>, plan: <><rect x="3" y="5" width="18" height="16" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  progress: <path d="M4 20V13M10 20V7M16 20V11M22 20V3" />, materials: <path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7" />, menu: <path d="M4 7h16M4 12h16M4 17h16" /> };
const Icon = ({ k }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{ICON[k]}</svg>;
const Tabs = ({ route }) => (<nav className="tabs" aria-label={t("Sections")}>{NAV.map(([k, l]) => <a key={k} href={`#app/${k}`} className="tab" aria-current={route === k ? "page" : undefined}><Icon k={k} /><span>{t(l)}</span></a>)}</nav>);
const MenuButton = ({ className, onOpen }) => <button type="button" className={className} aria-haspopup="dialog" onClick={onOpen}><Icon k="menu" /><span className="lb">{t("Menu")}</span></button>;

// The road to the exam: teal behind, crimson ahead, and a flag at today. The day count beside it says the same in words, so this is drawn for the eye only.
const Road = ({ share }) => share == null ? null : <div className="way" aria-hidden="true" data-end={share > .9 || undefined} style={{ "--p": `${(share * 100).toFixed(2)}%` }}><i /><b /></div>;
// The number is set larger wherever the learner's language puts it.
const counted = (text, n) => { const [before, after] = text.split(String(n)); return after === undefined ? text : <>{before}<b>{n}</b>{after}</>; };
const DaysChip = ({ n }) => (<span className="dchip" data-words={n < 1 || undefined}><span className="dl">{n > 1 ? counted(t("{n} days to exam", { n }), n) : examFlag(n)}</span>
  <span className="ds" aria-hidden="true">{n > 0 ? counted(tn(n, "{n} day", "{n} days"), n) : examFlag(n)}</span></span>);

function Frame({ route, ground, onSignOut, children }) {
  const [open, setOpen] = useState(false), [, redraw] = useReducer(n => n + 1, 0), u = session.user(), v = viewNow(u, useNow()), share = travelled(u?.planStart, u?.examDate, v.calendarDate), menu = () => setOpen(true);
  useEffect(() => setOpen(false), [route]);
  // The first plan is made after sign-in, once there is material. Until its start date is known, each page asks for it.
  useEffect(() => { const has = u => u?.planStart && u.preferences; if (has(session.user())) return; let live = true;
    api("/me").then(d => { const now = session.user(); if (live && now && d?.user) { session.set({ ...now, planStart: d.user.planStart || now.planStart, preferences: d.user.preferences }); redraw(); } }, () => { /* no road is shown */ }); return () => { live = false; }; }, [route]);
  return (<div className="app" data-ground={ground} data-script={["Hindi", "Telugu"].includes(u?.language) ? "indic" : undefined}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("Skip to content")}</a>
    <header className="top shell" data-ground="cream"><div className="nbar"><a href="#app/today" className="brand" aria-label={t("Focus Flow, Today")}><Logo size={36} /></a>
      <Tabs route={route} />{share != null && <DaysChip n={v.daysToExam} />}<ThemeToggle /><MenuButton className="ib" onOpen={menu} /></div><Road share={share} /></header>
    <main id="main" className="page" data-route={route} tabIndex={-1}>{children}</main>
    <div className="dock shell" data-ground="cream"><Road share={share} /><div className="dock-in"><Tabs route={route} /><MenuButton className="tab" onOpen={menu} /></div></div>
    <div className="scallop" aria-hidden="true" />
    <MenuSheet open={open} onClose={() => setOpen(false)} route={route} onSignOut={onSignOut} /></div>);
}

export default function Shell({ onSignOut }) {
  const [r, setR] = useState(parse()), [over, setOver] = useState(null), at = useRef(r);
  // A change of address moves between pages with a short fade, and a direction where the depth changes (see nav.js); the browser's own scroll restoring is replaced by nav.js, which knows when the new page is in place.
  useEffect(() => { if (!location.hash.startsWith("#app")) history.replaceState(null, "", "#app/today"); stamp(); manualScroll(true); at.current = parse(); setR(at.current);
    const h = () => { if (!location.hash.startsWith("#app")) return; const to = parse(), from = at.current; at.current = to; pageChanged(from, to, () => setR(to)); };
    addEventListener("hashchange", h); return () => { removeEventListener("hashchange", h); manualScroll(false); }; }, []);
  useEffect(() => { document.documentElement.dataset.text = localStorage.getItem("ff.text") || ""; document.documentElement.dataset.motion = localStorage.getItem("ff.motion") || ""; }, []);
  useEffect(() => { const id = setTimeout(fetchLater, 1200); return () => clearTimeout(id); }, []);
  useEffect(() => { document.title = `${t(TITLES[r] || "Today")} · FocusFlow`; }, [r]);
  const V = { today: Today, length: Length, learn: Learn, ask: Ask, practice: PracticeMenu, plan: Plan, materials: Materials, progress: Progress, rooms: Rooms, settings: Settings, help: Help, notebook: Notebook, "red-sheet": RedSheet, methods: Methods, session: Session, test: Test }[r] || Today;
  const ground = over || GROUND_OF[r] || "cream";
  return <GroundCtx.Provider value={setOver}><Frame route={r} ground={ground} onSignOut={onSignOut}><Suspense fallback={<Load>{t("Loading…")}</Load>}><V key={r} /></Suspense></Frame></GroundCtx.Provider>;
}
