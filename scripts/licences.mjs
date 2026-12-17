// Writes docs/THIRD_PARTY.md: every direct dependency of the client, the API and the agents service with the version installed,
// its licence as the package declares it, and its use; then a count of every installed package (direct and indirect) by licence,
// naming any that is GPL, AGPL, unknown or not on the accepted list (MIT, Apache-2.0, BSD, ISC).
//   node scripts/licences.mjs
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const USE = {
  "@fontsource-variable/archivo": "Display type", "@fontsource/barlow-condensed": "Condensed labels", "@fontsource/noto-sans-devanagari": "Hindi text", "@fontsource/noto-sans-telugu": "Telugu text",
  "@fontsource/source-sans-3": "Body text", katex: "Formulas", react: "Interface", "react-dom": "Interface", "react-markdown": "Summaries and notes", "rehype-katex": "Formulas in Markdown",
  "rehype-sanitize": "Removes unsafe HTML from model text", "remark-math": "Formulas in Markdown", "socket.io-client": "Study rooms, upload progress", gsap: "Landing page motion: ScrollTrigger and SplitText",
  lenis: "Smooth scroll on the landing page only", "@eslint/js": "Lint (development)", "@vitejs/plugin-react": "Build (development)", "axe-core": "Accessibility checks (development)", eslint: "Lint (development)",
  "eslint-plugin-react": "Lint (development)", "eslint-plugin-react-hooks": "Lint (development)", globals: "Lint (development)", sharp: "Portrait processing (development)", vite: "Build (development)",
  "@aws-sdk/client-s3": "File storage on S3", bcryptjs: "Password hashes", cors: "Cross-origin rules", dotenv: "Settings from .env", express: "HTTP API", "express-async-errors": "Errors in async routes",
  "express-rate-limit": "Rate limits", "google-auth-library": "Google sign-in", helmet: "Security headers", jsonwebtoken: "Sign-in tokens", mongoose: "MongoDB", multer: "Uploads", "socket.io": "Study rooms, upload progress",
  "@langchain/core": "Retriever and document types for Ask my notes", "@langchain/langgraph": "Upload and timetable steps as graphs", "@langchain/langgraph-checkpoint-mongodb": "Keeps each step in MongoDB", "ts-fsrs": "Review scheduling", "youtube-transcript": "YouTube captions",
  crewai: "Summariser and quiz agents", "google-genai": "Gemini client", "autogen-agentchat": "Plan explanation", "autogen-ext": "Plan explanation", fastapi: "Agents HTTP service", pydantic: "Request schemas",
  uvicorn: "Agents HTTP server", tiktoken: "Token counts", "python-dotenv": "Settings from .env", markitdown: "DOCX, PPTX and spreadsheet text", pypdfium2: "PDF text layer and page pictures",
  edgeparse: "Layout engine: headings, tables, columns", rapidocr: "Local OCR for pages without text", onnxruntime: "Runs the local OCR models and the topic tagger", tokenizers: "Tokeniser of the topic tagger", huggingface_hub: "Fetches the topic tagger's model", numpy: "Vectors of the topic tagger", "python-pptx": "Speaker notes and tables in PPTX", openpyxl: "XLSX stored values",
};
const OK = /^(MIT|ISC|0BSD|BSD(-[23]-Clause)?|Apache-2\.0|Python-2\.0|PSF-2\.0|Unlicense|CC0-1\.0|BlueOak-1\.0\.0|MIT-0|Zlib|CC-BY-4\.0|OFL-1\.1)$/;
const norm = l => String(l || "UNKNOWN").replace(/^\((.*)\)$/, "$1").replace(/Apache License,? Version 2\.0|Apache Software License|Apache 2\.0|Apache License 2\.0/i, "Apache-2.0").replace(/^BSD License$/i, "BSD").replace(/MIT License/gi, "MIT").replace(/^ISC License \(ISCL\)$/, "ISC").replace(/^3-Clause BSD License$/, "BSD-3-Clause")
  .replace(/^Python Software Foundation License$/, "PSF-2.0").replace(/^Mozilla Public License 2\.0 \(MPL 2\.0\)$/, "MPL-2.0");
const okAll = l => l.split(/ OR | AND |\s*[;,]\s*/).some(x => OK.test(x.trim()) || x.trim() === "MIT-CMU");
function npmPart(dir) {
  const pkg = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")), nm = join(root, dir, "node_modules"), info = name => { try { return JSON.parse(readFileSync(join(nm, name, "package.json"), "utf8")); } catch { return null; } };
  const direct = [...Object.keys(pkg.dependencies || {}).map(n => [n, false]), ...Object.keys(pkg.devDependencies || {}).map(n => [n, true])].map(([n, dev]) => { const p = info(n); return { name: n, version: p?.version || "not installed", licence: norm(typeof p?.license === "object" ? p.license.type : p?.license ?? p?.licenses?.[0]?.type), dev }; });
  const all = []; const walk = d => { if (!existsSync(d)) return; for (const e of readdirSync(d)) { if (e.startsWith(".")) continue; if (e.startsWith("@")) { walk(join(d, e)); continue; }
    const p = (() => { try { return JSON.parse(readFileSync(join(d, e, "package.json"), "utf8")); } catch { return null; } })(); if (p) { all.push({ name: p.name, version: p.version, licence: norm(typeof p.license === "object" ? p.license.type : p.license ?? p.licenses?.[0]?.type) }); walk(join(d, e, "node_modules")); } } };
  walk(nm); return { direct, all };
}
function pyPart() {
  const py = join(root, "agents/.venv/bin/python"); if (!existsSync(py)) return { direct: [], all: [] };
  const r = spawnSync(py, ["-I", "-c", `import json, importlib.metadata as m
out=[]
for d in m.distributions():
    md=d.metadata; lic=md.get("License-Expression") or ""
    if not lic:
        cls=[c.split(" :: ")[-1] for c in (md.get_all("Classifier") or []) if c.startswith("License ::")]
        lic=" OR ".join(cls) or (md.get("License") or "").split("\\n")[0][:60]
    if not lic or lic=="UNKNOWN":
        for f in (md.get_all("License-File") or []):
            try: head=(d.read_text(f) or d.read_text("licenses/"+f) or "")[:400]
            except Exception: head=""
            lic="MIT" if "Permission is hereby granted, free of charge" in head else "Apache-2.0" if "Apache License" in head else "BSD" if "Redistribution and use in source and binary forms" in head else lic
            if lic: break
    out.append({"name": md["Name"].lower(), "version": d.version, "licence": lic or "UNKNOWN"})
print(json.dumps(out))`], { encoding: "utf8" });
  const all = JSON.parse(r.stdout).map(x => ({ ...x, licence: norm(x.licence) })), wanted = readFileSync(join(root, "agents/requirements.txt"), "utf8").split("\n").map(l => l.replace(/#.*/, "").trim()).filter(Boolean).map(l => l.split(/[[<>=!~ ]/)[0].toLowerCase());
  return { direct: wanted.map(n => all.find(x => x.name === n) || { name: n, version: "not installed", licence: "UNKNOWN" }), all };
}
const parts = [["Client (`client/`)", npmPart("client")], ["API (`server/`)", npmPart("server")], ["Agents service (`agents/`, Python)", pyPart()]];
let md = `# Third-party software\n\nWritten by \`node scripts/licences.mjs\` from the packages installed on ${new Date().toISOString().slice(0, 10)}. Licences are as each package declares them; where a licence was read from the LICENSE file itself before adding a package, the note says so.\nAccepted: MIT, Apache-2.0, BSD, ISC (and public-domain equivalents). GPL and AGPL are refused. Never added: PyMuPDF, PyMuPDF4LLM, MinerU.\n`;
for (const [title, { direct, all }] of parts) {
  md += `\n## ${title}\n\n| Package | Version | Licence | Use |\n|---|---|---|---|\n` + direct.map(d => `| ${d.name}${d.dev ? " (dev)" : ""} | ${d.version} | ${d.licence} | ${USE[d.name] || "Indirect need of another package"} |`).join("\n") + "\n";
  const by = {}; for (const a of all) by[a.licence] = (by[a.licence] || 0) + 1;
  const odd = all.filter(a => !okAll(a.licence));
  md += `\nAll ${all.length} installed packages by licence: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} ${n}`).join(", ")}.\n`;
  md += odd.length ? `\nNot on the accepted list, to review: ${[...new Map(odd.map(o => [o.name, o])).values()].map(o => `${o.name} ${o.version} (${o.licence})`).join("; ")}.\n` : "\nEvery installed package is on the accepted list.\n";
}
const extra = join(root, "docs/THIRD_PARTY.notes.md"); if (existsSync(extra)) md += "\n" + readFileSync(extra, "utf8");
writeFileSync(join(root, "docs/THIRD_PARTY.md"), md); console.log("docs/THIRD_PARTY.md written");
