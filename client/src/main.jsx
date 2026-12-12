import { createRoot } from "react-dom/client"; import App from "./App.jsx"; import { Boundary, Offline } from "./Guard.jsx"; import { applyTokens } from "./tokens.js"; import { syncFx } from "./fx.js";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/barlow-condensed/600.css"; import "@fontsource/barlow-condensed/700.css"; import "@fontsource/barlow-condensed/800.css";
import "@fontsource/source-sans-3/400.css"; import "@fontsource/source-sans-3/600.css"; import "@fontsource/source-sans-3/700.css";
import "@fontsource/noto-sans-devanagari/400.css"; import "@fontsource/noto-sans-devanagari/600.css"; import "@fontsource/noto-sans-telugu/400.css"; import "@fontsource/noto-sans-telugu/600.css";
import "./style.css"; applyTokens();
// html.fx is present only while motion is allowed; it follows Settings and the system setting.
syncFx(); addEventListener("ff-prefs", syncFx); matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", syncFx);
 createRoot(document.getElementById("root")).render(<Boundary><Offline /><App /></Boundary>);
