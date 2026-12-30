import { useEffect, useReducer, useState } from "react"; import { Ended } from "./ui/StateCard.jsx";
import Privacy from "./screens/Privacy.jsx";
import { session } from "./lib/api.js"; import { t } from "./lib/i18n.js"; import { transition } from "./lib/nav.js"; import { setBook } from "./lib/book.js"; import { close as closeRooms, leave as leaveRoom } from "./lib/rooms.js";
import Landing, { Setup } from "./landing/Landing.jsx"; import Shell from "./Shell.jsx"; import { useEveningPage } from "./theme/theme.js";

const ENDED = "ff.ended";
// Three states, with no route of their own: signed out, signed in without an exam date, and the app itself.
export default function App() {
  const [, bump] = useReducer(n => n + 1, 0), u = session.user();
  const [ended, setEnded] = useState(() => { try { return !!sessionStorage.getItem(ENDED); } catch { return false; } }), [back, setBack] = useState(false);
  useEveningPage();
  useEffect(() => { const on = ["hashchange", "ff-language"]; on.forEach(e => addEventListener(e, bump)); return () => on.forEach(e => removeEventListener(e, bump)); }, []);
  useEffect(() => { if (!u) document.title = t("FocusFlow: a study coach for Indian exams"); }); // signed in, each page names itself
  // Signing in, finishing set-up and signing out move under the stroke as pages do. The address is cleared without adding a history entry.
  const done = () => transition(bump);
  const signOut = () => { leaveRoom(); closeRooms(); session.end(); history.replaceState(null, "", location.pathname + location.search); setBook(null); transition(bump); };
  if (location.hash === "#privacy") return <Privacy />;
  if (!u && ended) return <Ended onGo={() => { try { sessionStorage.removeItem(ENDED); } catch { /* nothing was kept */ } setEnded(false); setBack(true); }} />;
  if (!u) return <Landing onDone={done} signIn={back} />;
  if (!u.examDate) return <Setup onDone={done} />;
  return <Shell onSignOut={signOut} />;
}
