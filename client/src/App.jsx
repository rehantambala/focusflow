import { useEffect, useReducer } from "react";
import Privacy from "./Privacy.jsx";
import { session } from "./api.js"; import { t } from "./i18n.js"; import { transition } from "./nav.js"; import { close as closeRooms, leave as leaveRoom } from "./rooms.js";
import Landing, { Setup } from "./Landing.jsx"; import Shell from "./Shell.jsx"; import { useEveningPage } from "./theme.js";

// Three states, with no route of their own: signed out, signed in without an exam date, and the app itself.
export default function App() {
  const [, bump] = useReducer(n => n + 1, 0), u = session.user();
  useEveningPage();
  useEffect(() => { const on = ["hashchange", "ff-language"]; on.forEach(e => addEventListener(e, bump)); return () => on.forEach(e => removeEventListener(e, bump)); }, []);
  useEffect(() => { document.title = u ? "FocusFlow" : t("FocusFlow: a study coach for Indian exams"); });
  // Signing in or finishing set-up moves forward; signing out moves back. The address is cleared without adding a history entry.
  const done = () => transition(bump, session.user() ? "forward" : "back");
  const signOut = () => { leaveRoom(); closeRooms(); session.end(); history.replaceState(null, "", location.pathname + location.search); transition(bump, "back"); };
  if (location.hash === "#privacy") return <Privacy />;
  if (!u) return <Landing onDone={done} />;
  if (!u.examDate) return <Setup onDone={done} />;
  return <Shell onSignOut={signOut} />;
}
