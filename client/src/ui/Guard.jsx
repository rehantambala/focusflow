// The outer guard of the app: a plain screen if a page fails to draw, and a line while the device is offline.
import { Component, useEffect, useLayoutEffect, useRef, useState } from "react"; import { t } from "../lib/i18n.js";

export class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (<main role="alert" style={{ padding: 32, maxWidth: 560 }}><h1>{t("Something went wrong on this page.")}</h1><p>{t("Your work on the server is kept. Reload the page to continue.")}</p>
      <p><button type="button" className="lk" onClick={() => location.reload()}>{t("Reload")}</button></p></main>);
  }
}

export function Offline() {
  const [off, setOff] = useState(() => navigator.onLine === false), ref = useRef();
  // The header sticks below this line and a focused control scrolls clear of both: --off is the line's height, or nothing.
  useLayoutEffect(() => { const root = document.documentElement.style, fit = () => root.setProperty("--off", `${ref.current.offsetHeight}px`); if (!off) return void root.removeProperty("--off"); fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, [off]);
  useEffect(() => { const up = () => setOff(false), down = () => setOff(true); addEventListener("online", up); addEventListener("offline", down);
    return () => { removeEventListener("online", up); removeEventListener("offline", down); }; }, []);
  return <div ref={ref} role="status" className={off ? "offline" : "vh"}>{off ? t("You are offline. Changes cannot be saved until the connection returns.") : ""}</div>;
}
