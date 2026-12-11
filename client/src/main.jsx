import { createRoot } from "react-dom/client"; import App from "./App.jsx"; import { applyTokens } from "./tokens.js";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/barlow-condensed/600.css"; import "@fontsource/barlow-condensed/700.css"; import "@fontsource/barlow-condensed/800.css";
import "@fontsource/source-sans-3/400.css"; import "@fontsource/source-sans-3/600.css"; import "@fontsource/source-sans-3/700.css";
import "@fontsource/noto-sans-devanagari/400.css"; import "@fontsource/noto-sans-devanagari/600.css"; import "@fontsource/noto-sans-telugu/400.css"; import "@fontsource/noto-sans-telugu/600.css";
import "./style.css"; applyTokens(); createRoot(document.getElementById("root")).render(<App />);
