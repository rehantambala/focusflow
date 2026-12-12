// The evening theme: when it is on, and the change from one to the other. Used by every page, signed in or not.
import { useEffect, useRef, useState } from "react";
import { themeTransition } from "./fx.js";
import { isEvening } from "./tokens.js";

const eveningNow = () => isEvening(localStorage.getItem("ff.evening") || "auto", new Date().getHours());
export const ANNOUNCE = { true: "Evening theme on", false: "Daytime theme on" };

export function useEveningState() {
  const [on, set] = useState(eveningNow);
  useEffect(() => { const f = () => set(eveningNow()), id = setInterval(f, 15000); addEventListener("ff-prefs", f); document.addEventListener("visibilitychange", f);
    return () => { clearInterval(id); removeEventListener("ff-prefs", f); document.removeEventListener("visibilitychange", f); }; }, []);
  return on;
}

// A change the learner asked for starts at the control they used. A change with no such control behind it is the clock's.
let asked = null;
const markOrigin = e => { const r = e?.currentTarget?.getBoundingClientRect?.(); asked = { at: Date.now(), origin: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null }; };
export const setPref = (k, v, e) => { if (k === "ff.evening") markOrigin(e); localStorage.setItem(k, v); dispatchEvent(new Event("ff-prefs")); };

function liveRegion() {
  let el = document.getElementById("ff-theme-status");
  if (!el) { el = document.createElement("div"); el.id = "ff-theme-status"; el.className = "sr"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.append(el); }
  return el;
}

export function useEveningPage() { // sets the theme on the page; used once, by App
  const on = useEveningState(), shown = useRef(null);
  useEffect(() => {
    const apply = () => { document.documentElement.dataset.theme = on ? "evening" : ""; };
    const status = liveRegion(), first = shown.current === null;
    if (first || shown.current === on) { shown.current = on; apply(); return; } // the first paint has no transition
    shown.current = on;
    const mine = asked && Date.now() - asked.at < 2000 ? asked : null; asked = null;
    themeTransition(apply, mine?.origin, { evening: on, auto: !mine });
    status.textContent = ANNOUNCE[on];
  }, [on]);
  return on;
}
