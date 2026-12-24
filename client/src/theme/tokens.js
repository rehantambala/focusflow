// Colours and type follow the Topas reference the learner chose. Hex values were sampled from it.
// Every pair a component uses is checked in tokens.test.js.
const h2 = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a, b, t) => { const y = h2(b); return hex(h2(a).map((v, i) => v * (1 - t) + y[i] * t)); };
const lum = c => { const [r, g, b] = h2(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

export const PALETTE = {
  cream: "#FBFAF4",    // page ground and text on dark grounds
  oxblood: "#7C1820",  // text and rules on light grounds
  crimson: "#B21236",  // actions, numerals, the Progress ground
  teal: "#1D5F61",     // Plan, Materials and Rooms grounds; completed squares
  tealDeep: "#0F3A3C", // the strongest heatmap shade
  amber: "#FEB914",    // the Today ground and highlights; fill only, with oxblood on top
  amberDeep: "#F5AA00", // the second band of the landing page's ground; derived from amber
  amberSoft: "#F6D470",
  light: "#EFEFE3",    // empty squares and quiet panels
  error: "#B92C0E",
};
// Ground, ink (text and rules), accent (numerals and small headings) and action (the ticket button) for each screen.
export const GROUNDS = {
  cream:   { ground: "#FBFAF4", ink: "#7C1820", accent: "#B21236", action: "#B21236", onAction: "#FBFAF4", hl: "#FEB914", onHl: "#7C1820", flag: "#B21236", onFlag: "#FBFAF4", tile: "#B21236", onTile: "#FBFAF4", scallop: "#1D5F61" },
  amber:   { ground: "#FEB914", ink: "#7C1820", accent: "#B21236", action: "#B21236", onAction: "#FBFAF4", hl: "#FBFAF4", onHl: "#7C1820", flag: "#B21236", onFlag: "#FBFAF4", tile: "#B21236", onTile: "#FBFAF4", scallop: "#1D5F61" },
  teal:    { ground: "#1D5F61", ink: "#FBFAF4", accent: "#FEB914", action: "#B21236", onAction: "#FBFAF4", hl: "#FEB914", onHl: "#7C1820", flag: "#FBFAF4", onFlag: "#7C1820", tile: "#FBFAF4", onTile: "#7C1820", scallop: "#0F3A3C" },
  crimson: { ground: "#B21236", ink: "#FBFAF4", accent: "#FEB914", action: "#FBFAF4", onAction: "#7C1820", hl: "#FEB914", onHl: "#7C1820", flag: "#FBFAF4", onFlag: "#7C1820", tile: "#FBFAF4", onTile: "#7C1820", scallop: "#7C1820" },
  // Evening: a deep warm brown ground with two raised surfaces, a softened cream ink, a lifted crimson-rose accent (as crimson is on cream by day), and gold kept for flags, the active tab and highlights.
  // line (rules, brackets, borders) and ring (focus) exist only here; the day grounds fall back to their ink in style.css, so day colours are unchanged.
  evening: { ground: "#2A1A1D", surface: "#36232A", surface2: "#442E35", ink: "#E9DDCB", accent: "#EC9BA3", action: "#D2384F", onAction: "#FFF9EF", hl: "#F0BC4E", onHl: "#2A1A1D", flag: "#F0BC4E", onFlag: "#2A1A1D", tile: "#D2384F", onTile: "#FFF9EF", scallop: "#5E444A", line: "#9C8478", ring: "#F0BC4E" },
};
// The soft glow behind the page title and the faint grain are painted over the evening ground; tokens.test.js checks the worst case under both.
export const EVENING_FX = { glow: "#D2384F", glowAlpha: .16, grainAlpha: .05 };
// Which ground each screen sits on. Today changes with the exam date; see Shell.
export const GROUND_OF = { today: "amber", plan: "teal", progress: "crimson", materials: "teal", rooms: "teal", learn: "cream", practice: "cream", settings: "cream", help: "cream" };
export const TYPE = [
  ["Display", "Archivo, expanded, 900, capitals", "Page titles, 52 to 132 px"],
  ["Label", "Archivo, expanded, 800, capitals", "Flags, navigation, small headings"],
  ["Numeral", "Barlow Condensed 700 and 800", "Minutes, counts, option letters"],
  ["Body", "Source Sans 3, 400, 600 and 700", "16 to 20 px"],
];
const kv = o => Object.entries(o).map(([k, v]) => `--${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}:${v}`).join(";");
export const groundCss = () => Object.entries(GROUNDS).map(([k, v]) => k === "evening" ? `html[data-theme="evening"] .app{${kv(v)}}` : `:is(.app,.land-m)[data-ground="${k}"]{${kv(v)}}`).join("\n");
export function applyTokens() {
  const el = document.createElement("style"); el.id = "ff-grounds"; el.textContent = `:root{${kv(PALETTE)}}\n${groundCss()}`; document.head.append(el);
}
// Evening mode: on after 9 pm and before 5 am when set to Auto.
export const isEvening = (pref, hour) => pref === "on" || (pref !== "off" && (hour >= 21 || hour < 5));
