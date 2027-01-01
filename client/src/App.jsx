import { useEffect, useReducer, useRef, useState } from "react"; import { Ended, Failed } from "./ui/StateCard.jsx"; import { Load } from "./ui/shellkit.jsx"; import { pages, publicAt } from "./lib/pages.js";
import { api, session } from "./lib/api.js"; import { t } from "./lib/i18n.js"; import { pageChanged, stamp, transition } from "./lib/nav.js"; import { setBook } from "./lib/book.js"; import { close as closeRooms, leave as leaveRoom } from "./lib/rooms.js";
import Landing, { Setup } from "./landing/Landing.jsx"; import Shell from "./Shell.jsx"; import { useEveningPage } from "./theme/theme.js";

const ENDED = "ff.ended";
// The public pages, open to everyone at an address of their own (#privacy, or #privacy/long for a part of it), and the question to an older account. Their code is fetched when it is first asked for.
function Late({ draw }) {
  const [, redraw] = useReducer(n => n + 1, 0), [failed, setFailed] = useState(false), get = () => { setFailed(false); pages.load().then(redraw, () => setFailed(true)); }; useEffect(() => { if (!pages.now) get(); }, []);
  return pages.now ? draw() : <div className="app" data-ground="paper"><main id="main" className="page" tabIndex={-1}>{failed ? <Failed s={{ retry: get }} /> : <Load>{t("Loading…")}</Load>}</main></div>;
}
// Three states, with no route of their own: signed out, signed in without an exam date, and the app itself.
export default function App() {
  const [, bump] = useReducer(n => n + 1, 0), u = session.user();
  const [ended, setEnded] = useState(() => { try { return !!sessionStorage.getItem(ENDED); } catch { return false; } }), [back, setBack] = useState(false), at = useRef(publicAt(location.hash)), [open, setOpen] = useState(at.current);
  useEveningPage();
  // Between two pages of the app the shell moves by itself. To, from and inside a public page the change is made here.
  useEffect(() => { stamp(); const on = ["hashchange", "ff-language"], moved = e => { const from = at.current, to = publicAt(location.hash); at.current = to; if (e.type !== "hashchange" || !(from || to)) return bump();
      pageChanged(from, to, () => setOpen(to), { own: true, section: () => document.getElementById(location.hash.slice(1)) }); };
    on.forEach(e => addEventListener(e, moved)); const id = setTimeout(() => pages.load().catch(() => { /* asked for again when a page is opened */ }), 2500); return () => { clearTimeout(id); on.forEach(e => removeEventListener(e, moved)); }; }, []);
  useEffect(() => { if (!u && !open) document.title = t("FocusFlow: a study coach for Indian exams"); }); // signed in, each page names itself
  // A profile kept by this browser from before the box does not say whether it was accepted, so the server is asked.
  useEffect(() => { if (u && u.accepted === undefined) api("/me").then(d => { if (d?.user && session.user()) { session.set({ ...session.user(), ...d.user }); bump(); } }, () => { /* asked again at the next visit */ }); }, [u?.email]);
  // Signing in, finishing set-up and signing out move under the stroke as pages do. The address is cleared without adding a history entry.
  const done = () => transition(bump);
  const signOut = () => { leaveRoom(); closeRooms(); session.end(); history.replaceState(null, "", location.pathname + location.search); setBook(null); transition(bump); };
  if (open) return <Late draw={() => <pages.now key={open} page={open} />} />;
  if (!u && ended) return <Ended onGo={() => { try { sessionStorage.removeItem(ENDED); } catch { /* nothing was kept */ } setEnded(false); setBack(true); }} />;
  if (!u) return <Landing onDone={done} signIn={back} />;
  if (u.accepted === false) return <Late draw={() => <pages.accept onDone={done} />} />;
  if (!u.examDate) return <Setup onDone={done} />;
  return <Shell onSignOut={signOut} />;
}
