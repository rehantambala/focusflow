// The public pages and their addresses. Their words and layout are one file, loaded apart from the first script.
const NAMES = ["privacy", "terms", "security", "about", "help"];
export const publicAt = hash => { const name = hash.replace(/^#/, "").split("/")[0]; return NAMES.includes(name) ? name : ""; };
export const pages = { now: null, load: () => import("../public/Public.jsx").then(m => { pages.now = m.default; }) };
