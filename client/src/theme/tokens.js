// Colours and type follow design/highlighter: one object, the highlighter.
// Every pair a component uses is checked in tokens.test.js.
const h2 = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a, b, t) => { const y = h2(b); return hex(h2(a).map((v, i) => v * (1 - t) + y[i] * t)); };
const lum = c => { const [r, g, b] = h2(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

export const PALETTE = {
  paper: "#EDE8E6",    // the page ground, and text on dark grounds
  brown: "#47220E",    // text and rules on light grounds
  slate: "#3B1A14",    // the design's ink: dark grounds, main buttons and large numerals
  mark: "#FFA125",     // the highlighter: done, chosen, known, read, or the main button on a dark ground; never text on a light ground
  white: "#FFFFFF",    // cards
  rule: "#E3DAD6",     // empty squares, quiet panels and empty tracks
  jacket: "#CFC6C1",
  jacketShade: "#8F837D",
  ledge: "#7A4227",
  skin: "#C68A60",
  hair: "#1E0B07",     // outlines of the drawing and the strongest heatmap shade
  error: "#B92C0E",
  heat1: "#4A2A20", heat2: "#6E4233", heat3: "#C9A99B", heat4: "#EBDAD2", // the evening heatmap, from fewest to most
};
// Ground, ink (text and rules), accent (numerals and small headings) and action (the main button) for each screen.
export const GROUNDS = {
  paper: { ground: "#EDE8E6", ink: "#47220E", accent: "#3B1A14", action: "#3B1A14", onAction: "#FFFFFF", hl: "#FFA125", onHl: "#3B1A14", flag: "#3B1A14", onFlag: "#EDE8E6", tile: "#3B1A14", onTile: "#EDE8E6", scallop: "#CFC6C1" },
  mark:  { ground: "#FFA125", ink: "#3B1A14", accent: "#3B1A14", action: "#3B1A14", onAction: "#FFFFFF", hl: "#FFFFFF", onHl: "#3B1A14", flag: "#3B1A14", onFlag: "#EDE8E6", tile: "#3B1A14", onTile: "#EDE8E6", scallop: "#3B1A14" },
  slate: { ground: "#3B1A14", ink: "#EDE8E6", accent: "#FFA125", action: "#FFA125", onAction: "#3B1A14", hl: "#FFA125", onHl: "#3B1A14", flag: "#EDE8E6", onFlag: "#3B1A14", tile: "#EDE8E6", onTile: "#3B1A14", scallop: "#1E0B07" },
  // Evening. surface is a card and soft a quiet panel. line, shadow, shadowHot and ring (focus) exist only here; the day grounds fall back to their ink in style.css.
  evening: { ground: "#251009", surface: "#41211A", soft: "#2F170F", ink: "#F1E7E2", accent: "#FFA125", action: "#FFA125", onAction: "#3B1A14", hl: "#FFA125", onHl: "#3B1A14", flag: "#FFA125", onFlag: "#3B1A14", tile: "#F1E7E2", onTile: "#3B1A14", dash: "#3B1A14", scallop: "#5B382F",
    line: "rgba(241,231,226,.6)", shadow: "rgba(241,231,226,.2)", shadowHot: "rgba(255,161,37,.38)", ring: "#FFA125",
    heroMark: "#6B4412", heroSlate: "#160805", heroSoft: "#2F170F", moon: "#F1E7E2" }, // the darkened bands behind a screen's title, and the moon on them
};
// Which ground each screen sits on. Today changes with the exam date; see Shell.
export const GROUND_OF = { today: "paper", plan: "paper", progress: "paper", materials: "paper", rooms: "paper", learn: "paper", ask: "paper", practice: "paper", settings: "paper", help: "paper", notebook: "paper", "red-sheet": "paper", methods: "paper" };
export const TYPE = [
  ["Display", "Poppins 800, capitals", "Page titles"],
  ["Line", "Instrument Serif", "The sentence under a title"],
  ["Body", "Poppins 400 and 600", "16 to 20 px"],
  ["Chalk", "Kalam 700", "Words on the board"],
];
const kv = o => Object.entries(o).map(([k, v]) => `--${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}:${v}`).join(";");
export const groundCss = () => Object.entries(GROUNDS).map(([k, v]) => k === "evening" ? `html[data-theme="evening"] :is(.app,.shell){${kv(v)}}` : `:is(.app,.land-m,.shell)[data-ground="${k}"]{${kv(v)}}`).join("\n");
export function applyTokens() {
  const el = document.createElement("style"); el.id = "ff-grounds"; el.textContent = `:root{${kv(PALETTE)}}\n${groundCss()}`; document.head.append(el);
}
// Evening mode: on after 9 pm and before 5 am when set to Auto.
export const isEvening = (pref, hour) => pref === "on" || (pref !== "off" && (hour >= 21 || hour < 5));
