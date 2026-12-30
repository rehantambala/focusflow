import { useEffect, useReducer } from "react";
import Privacy from "./screens/Privacy.jsx";
import { session } from "./lib/api.js"; import { t } from "./lib/i18n.js"; import { transition } from "./lib/nav.js"; import { setBook } from "./lib/book.js"; import { close as closeRooms, leave as leaveRoom } from "./lib/rooms.js";
import Landing, { Setup } from "./landing/Landing.jsx"; import Shell from "./Shell.jsx"; import { useEveningPage } from "./theme/theme.js";

// Three states, with no route of their own: signed out, signed in without an exam date, and the app itself.
export default function App() {
  const [, bump] = useReducer(n => n + 1, 0), u = session.user();
  useEveningPage();
  useEffect(() => { const on = ["hashchange", "ff-language"]; on.forEach(e => addEventListener(e, bump)); return () => on.forEach(e => removeEventListener(e, bump)); }, []);
  useEffect(() => { if (!u) document.title = t("FocusFlow: a study coach for Indian exams"); }); // signed in, each page names itself
  // Signing in, finishing set-up and signing out move under the stroke as pages do. The address is cleared without adding a history entry.
  const done = () => transition(bump);
  const signOut = () => { leaveRoom(); closeRooms(); session.end(); history.replaceState(null, "", location.pathname + location.search); setBook(null); transition(bump); };
  if (location.hash === "#privacy") return <Privacy />;
  if (!u) return <Landing onDone={done} />;
  if (!u.examDate) return <Setup onDone={done} />;
  return <Shell onSignOut={signOut} />;
}
