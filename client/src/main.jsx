import { loadLanguage } from "./lib/i18n.js"; import { session } from "./lib/api.js";
import { createRoot } from "react-dom/client"; import App from "./App.jsx"; import { Boundary, Offline } from "./ui/Guard.jsx"; import { Wipe } from "./ui/ui.jsx"; import { applyTokens } from "./theme/tokens.js"; import { landing, syncAway, syncFx } from "./theme/fx.js"; import { pages, publicAt } from "./lib/pages.js"; import { openExams } from "./lib/openexams.js";
import "@fontsource/poppins/400.css"; import "@fontsource/poppins/600.css"; import "@fontsource/poppins/800.css"; import "@fontsource/instrument-serif/400.css"; import "@fontsource/kalam/700.css";
import "@fontsource/noto-sans-devanagari/400.css"; import "@fontsource/noto-sans-devanagari/600.css"; import "@fontsource/noto-sans-telugu/400.css"; import "@fontsource/noto-sans-telugu/600.css";
import "./style.css"; applyTokens();
// html.fx is present only while motion is allowed; it follows Settings and the system setting.
syncFx(); addEventListener("ff-prefs", syncFx); syncAway(); document.addEventListener("visibilitychange", syncAway); matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", syncFx);
 // The page is drawn once its main fonts (and, signed out, the landing motion) are in, so that text does not jump as they arrive. It never waits more than 600 ms for them.
const draw0 = () => createRoot(document.getElementById("root")).render(<Boundary><Offline /><App /><Wipe /></Boundary>);
// The learner's language file is loaded before the first paint; English needs none.
const draw = () => loadLanguage(session.user()?.language).catch(() => {}).finally(draw0);
const fonts = ['400 1em Poppins', '600 1em Poppins', '800 1em Poppins', '400 1em "Instrument Serif"'].map(f => document.fonts?.load(f));
if (publicAt(location.hash)) fonts.push(pages.load()); else if (!session.user()) fonts.push(landing.load(), openExams.load());
Promise.race([Promise.allSettled(fonts), new Promise(done => setTimeout(done, 600))]).then(draw);
