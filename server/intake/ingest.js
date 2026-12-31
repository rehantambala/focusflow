// The rules for an uploaded file that need no network and no database: what is accepted, how it is cut up, and what it will cost.
const whole = (v, fallback) => (Number.isInteger(+v) && +v > 0 ? +v : fallback);
export const LIMITS = {
  uploadMb: whole(process.env.MAX_UPLOAD_MB, 50),   // 50 MB is also the most Gemini's Files API takes for one PDF
  pages: whole(process.env.MAX_PAGES, 300),
  chars: whole(process.env.MAX_CHARS, 1_500_000),   // text kept from one file
  calls: whole(process.env.MAX_UPLOAD_CALLS, 22),   // model calls one upload may make: ten groups at two calls each, the second check and the topic tags
  readBatch: 15,        // pages the model reads in one call
  chunkChars: 12_000,   // about 3,000 tokens
  chunksPerCall: 5,
  groupChars: whole(process.env.GROUP_CHARS, 40_000),   // text for one group, which the Summariser and then the Quiz agent read, about 10,000 tokens (the agents service reads at most 150,000)
  cardsPerCall: Math.min(20, whole(process.env.CARDS_PER_CALL, 8)), // cards one call writes, with half as many questions; short answers finish before the time limit
};
export const tooLarge = () => `That file is larger than ${LIMITS.uploadMb} MB. Split it, or export it with smaller images, then upload it again.`;

const starts = (b, bytes) => b.length >= bytes.length && bytes.every((v, i) => b[i] === v);
const zip = b => starts(b, [0x50, 0x4b, 0x03, 0x04]), jpeg = b => starts(b, [0xff, 0xd8, 0xff]), plainText = b => !b.subarray(0, 8192).includes(0);
const TYPES = { pdf: b => b.subarray(0, 1024).includes("%PDF-"), docx: zip, pptx: zip, xlsx: zip, csv: plainText, txt: plainText, md: plainText,
  png: b => starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), jpg: jpeg, jpeg };

// The name says how a file is read, and its first bytes must agree. Returns { ext } or { error }.
export function checkFile(name, buffer) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name || "")?.[1] || "").toLowerCase();
  if (ext === "doc" || ext === "ppt" || ext === "xls") return { error: "Save the file as .docx, .pptx or .xlsx and upload it again." };
  if (ext === "xlsm") return { error: "Workbooks with macros are not read. Save it as a plain .xlsx workbook and upload it again." };
  if (!Object.hasOwn(TYPES, ext)) return { error: "Upload a PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), CSV, text, Markdown, PNG or JPEG file." };
  if (!buffer?.length) return { error: "That file is empty. Choose another." };
  if (!TYPES[ext](buffer)) return { error: `That file is not really a .${ext} file. Save it again in that format, or upload it under its true name.` };
  return { ext };
}

const HEADING = /^(?:#{1,6}\s+\S|(?:chapter|unit|module|lecture)\s+[\divxlc]+\b)/i;
const SECTION = /\n(?=#{1,6}\s+\S|(?:Chapter|Unit|Module|Lecture|CHAPTER|UNIT|MODULE|LECTURE)\s+[\dIVXLC]+\b)/;
const titleOf = line => line.replace(/^#+\s*/, "").trim().slice(0, 120);
const labelOf = unit => unit[0].toUpperCase() + unit.slice(1);

const PAGE_NUMBER = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i, EDGE = 2, SHORT = 100;
const edgeKey = line => line.trim().toLowerCase().replace(/\d+/g, "#");
// Running headers, footers and page numbers: short lines at the top or bottom of most pages. They are left out of what is sent to
// the model; the stored page keeps them.
export function stripRepeated(pages) {
  const split = pages.map(p => String(p.text || "").split("\n"));
  const edges = lines => { const full = lines.map((l, i) => [l.trim(), i]).filter(([l]) => l); return [...new Set([...full.slice(0, EDGE), ...full.slice(-EDGE)].map(([, i]) => i))]; };
  const seen = new Map();
  for (const lines of split) for (const key of new Set(edges(lines).filter(i => lines[i].length < SHORT).map(i => edgeKey(lines[i])))) seen.set(key, (seen.get(key) || 0) + 1);
  const least = Math.max(3, Math.ceil(pages.length * 0.6));
  return pages.map((p, n) => {
    const lines = split[n], drop = new Set(edges(lines).filter(i => PAGE_NUMBER.test(lines[i].trim()) || (lines[i].length < SHORT && seen.get(edgeKey(lines[i])) >= least)));
    return drop.size && drop.size < lines.filter(l => l.trim()).length ? { ...p, text: lines.filter((_, i) => !drop.has(i)).join("\n") } : p;
  });
}

// ---------- YouTube ----------
export function videoLink(href) {
  const u = new URL(href);
  if (u.pathname === "/playlist" || (u.pathname === "/watch" && !u.searchParams.get("v"))) return { error: "Paste the link of one video, not a playlist." };
  const short = /^\/(?:shorts|live)\/([\w-]{11})/.exec(u.pathname); // the transcript library reads only the watch form
  const id = short?.[1] || (u.hostname === "youtu.be" ? u.pathname.slice(1).replace(/\/$/, "") : u.searchParams.get("v") || /^\/(?:embed|v)\/([\w-]+)/.exec(u.pathname)?.[1]);
  if (!VIDEO_ID.test(id || "")) return { error: "That link does not name a video. Copy the link again from the video's own page." };
  return { url: short ? `https://www.youtube.com/watch?v=${short[1]}` : href, id };
}
export const VIDEO_ID = /^[\w-]{11}$/, noCaptions = e => /Disabled|NotAvailable/.test(e?.constructor?.name || "");
// The captions as parts of text, as partsOf cuts them, each with its times: [where in the text, the second a caption begins at]. The transcript library gives
// milliseconds in one format of captions and seconds in the other; no caption lasts under a tenth of a second or over a minute as a rule, so the middle length tells them apart.
export function videoParts(rows, size = 3000) {
  const lengths = rows.map(r => Number(r.duration)).filter(d => d > 0).sort((a, b) => a - b), per = lengths[lengths.length >> 1] > 100 ? 1000 : 1, out = [];
  for (const r of rows) {
    const text = String(r.text ?? "").replace(/\s+/g, " ").trim(), at = Math.floor(Number(r.offset) / per); if (!text) continue;
    let now = out.at(-1); if (!now || now.text.length + 1 + text.length > size) out.push((now = { n: out.length + 1, text: "", route: "local", times: [] }));
    const from = now.text ? now.text.length + 1 : 0; now.text = now.text ? `${now.text} ${text}` : text; if (Number.isInteger(at) && at >= 0) now.times.push([from, at]);
  }
  return out;
}
export function transcriptProblem(e) {
  const kind = e?.constructor?.name || "";
  if (/TooManyRequest/.test(kind)) return "YouTube is refusing requests from this server just now. Paste the transcript as text, or try again later.";
  if (/VideoUnavailable/.test(kind)) return "That video is unavailable. It may be private, removed, age-restricted or still live. Choose another, or paste the notes as text.";
  if (/Disabled|NotAvailable/.test(kind)) return "That video has no captions that can be read. Choose another, or paste the notes as text.";
  return "The transcript of that video could not be read. It may be private, age-restricted, live or without captions, or YouTube may be refusing the request. Try another video, or paste the notes as text.";
}

// Parts of at most about 3,000 tokens, cut at headings first, then between pages or paragraphs. Each keeps its page marks.
export function chunkPages(given, unit = "page", size = LIMITS.chunkChars) {
  const pages = stripRepeated(given), out = [];
  let now = null;
  const close = () => { if (now) out.push({ text: now.text.trim(), from: now.from, to: now.to }); now = null; };
  for (const p of pages) {
    if (!p.text?.trim()) continue;
    const mark = `[${labelOf(unit)} ${p.n}]\n`;
    for (const section of p.text.split(SECTION)) {
      if (now && HEADING.test(section) && now.text.length > size / 3) close();
      let rest = section.trim();
      while (rest) {
        if (now && now.text.length + mark.length + rest.length > size) close();
        let piece = rest;
        if (piece.length > size - mark.length) { // a page or paragraph longer than one part
          const room = size - mark.length, cut = Math.max(piece.lastIndexOf("\n", room), piece.lastIndexOf(" ", room));
          piece = piece.slice(0, cut > room / 2 ? cut : room);
        }
        rest = rest.slice(piece.length).trim();
        now ||= { text: "", from: p.n, to: p.n };
        now.text += mark + piece.trim() + "\n\n"; now.to = p.n;
      }
    }
  }
  close();
  return out;
}
// Plain text has no pages of its own: it is held in parts of about one page, so that a very long one can still be chosen from.
export function partsOf(text, size = 3000) {
  const out = [];
  for (let rest = text.trim(); rest; ) {
    let cut = rest.length;
    if (cut > size) { const at = Math.max(rest.lastIndexOf("\n", size), rest.lastIndexOf(" ", size)); cut = at > size / 2 ? at : size; }
    out.push({ n: out.length + 1, text: rest.slice(0, cut).trim(), route: "local" }); rest = rest.slice(cut).trim();
  }
  return out;
}
export const groups = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const ASSUMED_PAGE_CHARS = 2500; // for a page the model has still to read
// Parts are put together, in order, into groups of at most groupChars: each group is two calls, one for its summary and one for its cards and questions.
export function groupChunks(chunks, size = LIMITS.groupChars) {
  const out = [];
  for (const c of chunks) {
    const last = out.at(-1);
    if (last && last.text.length + 2 + c.text.length <= size) Object.assign(last, { text: `${last.text}\n\n${c.text}`, to: c.to });
    else out.push({ ...c });
  }
  return out;
}
// The model calls an upload will need: reading weak pages, GROUP_CALLS for each group of parts (the Summariser, then the Quiz agent),
// one second check for the questions of every group, and (with a syllabus) the calls that file the cards under topics, one for each batch of tagBatch
// cards. tagBatch is the agents service's own limit; while it is not known, one call is counted. cards: as many as the groups are asked to write.
export const GROUP_CALLS = 2;
export function estimateCalls(pages, { unit = "page", tagging = true, tagBatch = 0, cards } = {}) {
  const weak = pages.filter(p => p.route === "weak").length, stand = "x ".repeat(ASSUMED_PAGE_CHARS / 2);
  const parts = groupChunks(chunkPages(pages.map(p => (p.route === "weak" && !p.text?.trim() ? { ...p, text: stand } : p)), unit)).length;
  const reading = Math.ceil(weak / LIMITS.readBatch);
  const batches = tagBatch > 0 ? Math.ceil((cards ?? parts * LIMITS.cardsPerCall) / tagBatch) : 1;
  return { reading, groups: parts, total: reading + parts * GROUP_CALLS + 1 + (tagging ? batches : 0) };
}

// The text of one part of a group that was cut in half: from start to end, beginning with the mark of the page it starts in.
const MARK = /\[[A-Z][a-z]+ (\d+)\]\n/g, marksIn = text => [...text.matchAll(MARK)];
export function pieceOf(text, start = 0, end = text.length) {
  const piece = text.slice(start, end), before = marksIn(text.slice(0, start)).at(-1);
  return before && !/^\[[A-Z][a-z]+ \d+\]\n/.test(piece) ? before[0] + piece : piece;
}
export const pagesIn = text => { const n = marksIn(text).map(m => +m[1]); return n.length ? { from: n[0], to: n.at(-1) } : {}; };
// Where to cut a stretch of text in two: at the page mark nearest the middle, otherwise at a line or a word.
export function middleOf(text, start, end) {
  const half = (start + end) / 2, quarter = (end - start) / 4, near = marksIn(text).map(m => m.index).filter(i => Math.abs(i - half) < quarter).sort((a, b) => Math.abs(a - half) - Math.abs(b - half))[0];
  if (near) return near;
  for (const gap of ["\n", " "]) { const i = text.lastIndexOf(gap, half); if (i > start + quarter) return i + 1; }
  return Math.floor(half);
}

// Why a page could not be read, as a learner may see it: how the reader's process ended is kept with the page for whoever runs FocusFlow, and taken off here.
export const plainWhy = why => why?.replace(/ \(exit -?\d+\)$| \[reader: .*$/s, "");

// Every page of a file, accounted for: read here (from its text, its layout or by local OCR), read by the model, failed with a reason, or in a
// chapter that was not chosen. The counts must add up to the file's own number of pages; if they do not, the code is wrong and says so.
const ROUTES = ["local", "layout", "ocr", "model", "typed", "failed"]; // typed: the learner wrote the text of a page that could not be read
export function accountOf(pages, total, unit, note) {
  const routes = Object.fromEntries(ROUTES.map(k => [k, pages.filter(p => p.route === k).length]).filter(([k, n]) => k !== "typed" || n)), left = total - pages.length, sum = Object.values(routes).reduce((a, b) => a + b, 0);
  if (left < 0 || sum + left !== total) throw new Error(`page count: ${JSON.stringify(routes)} and ${left} not chosen do not add up to ${total}`);
  const failed = pages.filter(p => p.route === "failed");
  return { unit, covered: sum - routes.failed, total, left, routes, reasons: failed.slice(0, 20).map(p => ({ n: p.n, why: (plainWhy(p.why) || "it could not be read").slice(0, 120) })), ...(note && { note: String(note).slice(0, 200) }) };
}

// Files whose pages the model can read from their picture, and what may be wrong with one page of handwriting. Null when there is nothing to say.
export const PICTURED = ["pdf", "png", "jpg", "jpeg"], PAGE_CHARS = 20_000;
export function problemOf(p) {
  const text = !!p.text?.trim(), why = plainWhy(p.why) || "";
  if (text) return p.look === "dark" ? "faint" : null;
  if (/model was not available|took too long to answer|refused the request|could not be reached|not set up/.test(why)) return "later";
  return p.look === "dark" ? "dark" : p.blank || p.look === "blank" ? "blank" : /megapixels|too large/.test(why) ? "large" : "unread";
}
// One page as the learner left it. Its headings came from the first reading, so they go when its text has changed.
export function correctedPage({ headings, ...p }, given) {
  const text = given.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim(), same = text === (p.text || "").trim(), rest = { ...p, checked: true };
  if (same) return { ...rest, ...(headings && { headings }) };
  if (!text) return { ...rest, text: "", route: "failed", why: "it was left empty" };
  const { why: _why, blank: _blank, ...read } = rest; return { ...read, text, route: p.route === "failed" || p.blank ? "typed" : p.route };
}

// What to tell the learner when no page of a file could be read: the reason most of its pages give. Null when any page has text, or none failed.
const UNREAD = [
  [/megapixels/, "That file could not be read: its pictures are too large. Save it with smaller pictures and upload it again."],
  [/too much memory/, "That file could not be read: its pages need too much memory. Save it with fewer or smaller pictures and upload it again."],
  [/took longer than|-second limit/, "That file could not be read: its pages take too long to read. Split it, then upload the parts."],
  [/^/, "That file could not be read. Save it again and upload it."],
];
export function unreadReason(pages) {
  const failed = pages.filter(p => p.route === "failed"); if (!failed.length || pages.some(p => p.text?.trim())) return null;
  const counts = UNREAD.map(() => 0); for (const p of failed) counts[UNREAD.findIndex(([re]) => re.test(plainWhy(p.why) || ""))]++;
  return UNREAD[counts.indexOf(Math.max(...counts))][1];
}

// What it costs to read again only the pages that were not read: the reading calls, the groups that hold those pages (their text changes, so
// they are written again), and one second check. The groups are cut as they would be once the pages have text.
export function gapCost(pages, unit = "page") {
  const gaps = pages.filter(p => p.route === "failed" || p.route === "weak").map(p => p.n), stand = "x ".repeat(ASSUMED_PAGE_CHARS / 2);
  if (!gaps.length) return { pages: [], reading: 0, groups: 0, total: 0 };
  const filled = pages.map(p => (gaps.includes(p.n) && !p.text?.trim() ? { ...p, text: stand } : p));
  const groups = groupChunks(chunkPages(filled, unit)).filter(g => gaps.some(n => n >= g.from && n <= g.to)).length, reading = Math.ceil(gaps.length / LIMITS.readBatch);
  return { pages: gaps, reading, groups, total: reading + groups * GROUP_CALLS + (groups ? 1 : 0) };
}

// What the learner can choose from when a file is too long: its headings, or blocks of pages where it has none.
export function chaptersOf(pages, unit = "page", block = 20) {
  const found = [];
  for (const p of pages) {
    const line = (p.text || "").split("\n").map(l => l.trim()).filter(Boolean).slice(0, 3).find(l => HEADING.test(l));
    if (line && titleOf(line) !== found.at(-1)?.title) found.push({ title: titleOf(line), from: p.n });
  }
  if (found.length < 2 || found.length > 60) {
    return groups(pages, block).map(g => ({ title: `${labelOf(unit)}s ${g[0].n} to ${g.at(-1).n}`, from: g[0].n, to: g.at(-1).n }));
  }
  if (found[0].from > pages[0].n) found.unshift({ title: "Opening pages", from: pages[0].n });
  return found.map((c, i) => ({ ...c, to: i + 1 < found.length ? Math.max(c.from, found[i + 1].from - 1) : pages.at(-1).n }));
}
export const inChapters = (pages, chapters, chosen) => pages.filter(p => chosen.some(i => chapters[i] && p.n >= chapters[i].from && p.n <= chapters[i].to));
