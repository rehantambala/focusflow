import { list, locale, said, t, tn } from "./i18n.js";
// Certainty-based marking (the University College London scheme): level 1, 2 or 3 earns 1, 2 or 3 marks when right and 0, -2 or -6 when wrong.
export const CERTAINTY = [
  { level: 1, label: "Guessing", hint: "Below about two in three" },
  { level: 2, label: "Fairly sure", hint: "Two in three to four in five" },
  { level: 3, label: "Certain", hint: "More than four in five" },
];
export const MARKS = { 1: [1, 0], 2: [2, -2], 3: [3, -6] };
export const mark = (level, right) => (MARKS[level] ? MARKS[level][right ? 0 : 1] : 0); // level 0: no confidence stated, so no certainty marks either way
// How often an answer at a level must be right before it earns more than the level below it: p = (wj - wi) / ((ri - rj) + (wj - wi)), from the marks themselves. The lowest level has none.
export function breakEven(level, marks = MARKS) {
  const under = Object.keys(marks).map(Number).filter(l => l < level).sort((a, b) => b - a)[0]; if (!marks[level] || under === undefined) return null;
  const [ri, wi] = marks[level], [rj, wj] = marks[under]; return (wj - wi) / ((ri - rj) + (wj - wi));
}
export const mostMarks = n => n * Math.max(...Object.values(MARKS).map(([right]) => right)); // every answer right, at the highest certainty
// What being certain and wrong cost: how many answers, the marks they lost, and the total without them. Null when there were none.
export function certainCost(log) {
  const top = Math.max(...Object.keys(MARKS).map(Number)), n = log.filter(x => x.level === top && !x.right).length; if (!n) return null;
  const cost = -n * mark(top, false); return { n, cost, without: log.reduce((s, x) => s + mark(x.level, x.right), 0) + cost };
}
// The four ratings after a card is turned over. The numbers are what the server stores and match FSRS: 0 Again, 1 Hard, 2 Good, 3 Easy.
export const GRADES = [{ grade: 0, label: "Again", hint: "I did not know it" }, { grade: 1, label: "Hard", hint: "I recalled it with difficulty" }, { grade: 2, label: "Good", hint: "I recalled it" }, { grade: 3, label: "Easy", hint: "I recalled it at once" }];
export const recalled = grade => grade > 0; // anything but Again counts as remembered
export const fmt = n => (n < 0 ? `\u2212${-n}` : String(n));
export const signed = m => (m > 0 ? `+${m}` : m < 0 ? `\u2212${-m}` : "0");

export function summarise(log) {
  const by = CERTAINTY.map(c => { const x = log.filter(r => r.level === c.level); return { ...c, n: x.length, right: x.filter(r => r.right).length }; });
  return { score: log.reduce((s, r) => s + mark(r.level, r.right), 0), right: log.filter(r => r.right).length, total: log.length, skipped: log.filter(r => !r.level).length,
    confidentWrong: log.filter(r => r.level >= 2 && !r.right).length, by };
}
export const calibrationLines = by => by.filter(b => b.n).map(b => t("{label}: {right} of {n} right", { label: t(b.label), right: b.right, n: b.n }));
export function byTopic(log) {
  const by = new Map(); // a topic is the learner's own text, so never the key of a plain object
  log.forEach(x => { const o = by.get(x.topic) || { topic: x.topic, correct: 0, total: 0, confidentWrong: 0 }; by.set(x.topic, o);
    o.total++; o.correct += x.right ? 1 : 0; o.confidentWrong += x.level >= 2 && !x.right ? 1 : 0; });
  return [...by.values()];
}

// True when at least one material is ready to study from. Without one the plan cannot be built, so the page offers the upload instead.
export const hasReadyMaterial = decks => Array.isArray(decks) && decks.some(d => d && d.status === "ready");

// A key that changes when the timetable is rebuilt, and not when the learner moves, skips or completes one day: the source, the number of days, the first date and the weak topics.
export const planKey = p => (p && Array.isArray(p.days) && p.days.length ? [p.source || "", p.days.length, p.days[0].date, (p.weakTopics || []).map(w => w.topic).join(",")].join("|") : "");

// Topics to work on first: at least three answers (fewer is too little to judge), and below the 80% band the heatmap calls strong. Weakest first, at most three.
export const workFirst = rows => rows.filter(r => r.total >= 3 && r.correct / r.total < .8).sort((a, b) => a.correct / a.total - b.correct / b.total).slice(0, 3);

// How much a session can hold: the same sums the server uses (recall cards take 0.8 minutes, mixed questions 2).
export const SHARE = { both: [.4, .6], recall: [1, 0], mixed: [0, 1] };
export const sessionShape = (minutes, mode = "both") => { const [a, b] = SHARE[mode] || SHARE.both; return { cards: Math.floor(minutes * a / .8), questions: Math.floor(minutes * b / 2) }; };
export const LENGTHS = [10, 15, 25, 40];

// One reason for today's session, from the learner's own data (technique T12). Plain code, not a model.
export function whyToday({ returning = 0, dueCount = 0, mixed = 0, mode = "both" }) {
  if (returning > 0) return tn(returning, "{n} answer you were sure about was incorrect. It returns today.", "{n} answers you were sure about were incorrect. They return today.");
  if (dueCount > 0) return `${tn(dueCount, "{n} card is due for review today.", "{n} cards are due for review today.")}${mode !== "recall" && mixed ? t(" The questions mix topics so that you choose the method yourself.") : ""}`;
  if (mixed > 0) return t("No cards are due. Today is mixed practice, which trains choosing the right method.");
  return t("Nothing is due today.");
}

// A suggested label for a wrong answer, from certainty alone. The learner can change it, and the choice is stored with the answer.
// The learner's own tag on a wrong answer. It is never filled in for them.
export const ERROR_TYPES = [
  { id: "did-not-know", label: "Did not know", note: "You did not yet have what this question needs." },
  { id: "misread", label: "Misread the question", note: "Read the question once more and mark what it asks for." },
  { id: "slip", label: "Careless slip", note: "You knew this and made a small error, such as a sign or a unit." },
  { id: "guess", label: "Guessed", note: "You were guessing, so this says little about what you know." },
];
export const mistakeLine = m => Object.entries(m).map(([id, n]) => `${t(ERROR_TYPES.find(e => e.id === id)?.label || (id === "formula" ? "Formula" : "Other"))}: ${n}`).join(" · ");
export const verdictFlag = (level, right) => (right ? t("{certainty}, and correct", { certainty: CERTAINTY[level - 1] ? t(CERTAINTY[level - 1].label) : t("No certainty stated") }) : t("{certainty}, and incorrect", { certainty: CERTAINTY[level - 1] ? t(CERTAINTY[level - 1].label) : t("No certainty stated") }));
export const letter = n => String.fromCharCode(65 + n);

// One sentence from the server's confidence figures (answers of the last seven days). Nothing is estimated here.
export function confidenceLine(c) {
  const parts = [t("In the last {days} days you stated how sure you were on {v1} of {answers}.", { days: c.days, v1: tn(c.stated, "{n} answer", "{n} answers"), answers: c.answers }),
    c.certainMisses ? tn(c.certainMisses, "{n} answer you marked “Certain” was incorrect.", "{n} answers you marked “Certain” were incorrect.") : t("None of the answers you marked “Certain” was incorrect.")];
  if (c.sureMisses > c.certainMisses) parts.push(tn(c.sureMisses, "Counting “Fairly sure” as well, {n} answer was incorrect.", "Counting “Fairly sure” as well, {n} answers were incorrect."));
  return parts.join(" ");
}

// Shown while the agents wait to call the model again.
export const retryLine = e => (e.queued != null ? (e.queued > 0 ? t("Queued, {n} ahead.", { n: e.queued }) : t("Queued, next in line."))
  : t("The model is busy: retrying, attempt {attempt} of {of}.", { attempt: e.attempt, of: e.of }));

// Why an upload failed. Only a file that cannot be read, or is empty, is blamed; uploads from before the cause was recorded say only that they did not finish.
export function failureLine(f) {
  if (f?.cause === "not_configured") return t("Study agents are not set up correctly. This is not a problem with your file. Your file is kept.");
  if (f?.cause === "busy") return t("The study agents did not answer in time. Your file is kept. Try again in a few minutes.");
  if (f?.cause === "file_problem") return t("This file could not be processed. Remove it and try a smaller or clearer file.");
  return f?.error ? said(f.error) : t("This upload did not finish.");
}

// The words on the button that reads a file again, or "" when there is none. A setup failure is retried once the setup is mended, on the stored file.
export const stoppedBySetup = d => d?.failure?.cause === "not_configured" || !!d?.progress?.failed?.some(f => f.error === "The study agents are not set up correctly.");
export function retryLabel(d, due = false) {
  if (d.status === "failed" && d.failure?.cause === "not_configured") return t("Check again");
  return (d.status === "failed" && (d.ext || d.failure?.cause === "busy")) || due ? t("Try again") : "";
}

// Seconds since a moment by the wall clock, so a paper left open while the computer sleeps has still used that time.
export const elapsedSince = (began, now = Date.now()) => Math.max(0, (now - began) / 1000);

/* ---------- Uploads ---------- */
export const UPLOAD = { mb: 50, pages: 300, accept: ".pdf,.docx,.pptx,.xlsx,.csv,.txt,.md,.png,.jpg,.jpeg" };
export const tooBig = file => (file && file.size > UPLOAD.mb * 1048576 ? t("That file is larger than {mb} MB. Split it, or export it with smaller images, then choose it again.", { mb: UPLOAD.mb }) : "");
// The one state of a file: working, choose, paused, attention (it failed, or nothing could be read), gaps (made, but some pages were not read) or ready.
export function deckState(d) {
  const c = d.coverage, gaps = (c?.routes?.failed || 0) > 0 || (d.progress && d.progress.done < d.progress.of);
  if (d.status === "paused") return "paused";
  if (d.status === "failed") return "attention";
  if (d.status === "choose" || d.status === "confirm") return "choose";
  if (d.status !== "ready") return "working";
  if ((c && c.total > 0 && c.covered === 0) || (!d.cards?.length && !d.mcqs?.length)) return "attention";
  return gaps ? "gaps" : "ready";
}
export const STATE_FLAG = { ready: "Ready", gaps: "Ready with gaps", attention: "Needs attention", paused: "Paused", choose: "Choose chapters", working: "Processing" };
export const NOTHING_READ = "No page could be read, so nothing was made from this file. Check that it is not damaged or protected, then add it again.";
const spell = s => (s >= 60 ? t("{m} min {s} s", { m: Math.floor(s / 60), s: s % 60 }) : t("{s} s", { s }));
// The line of a file that is being worked on. It changes every ten seconds, so a long wait does not look like a stop.
export function workingLine(d, now = Date.now()) {
  const from = d.startedAt ? +new Date(d.startedAt) : 0, time = spell(from ? Math.max(0, Math.floor((now - from) / 10_000)) * 10 : d.now?.seconds ?? 0);
  return d.now?.group ? t("Writing group {group} of {groups}. Working for {time}.", { group: d.now.group, groups: d.now.groups, time }) : t("Working for {time}.", { time });
}
// A paused file: when it will be tried again, in the learner's time zone.
export function nextTryLine(at, zone, now = Date.now()) {
  if (!at) return ""; const z = zone || "Asia/Kolkata", day = o => new Intl.DateTimeFormat(o.month === "long" ? locale() : "en-GB", { timeZone: z, ...o }).format(new Date(at));
  const same = day({ year: "numeric", month: "2-digit", day: "2-digit" }) === new Intl.DateTimeFormat("en-GB", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  return t(same ? "The next try is at {time} today." : "The next try is at {time} on {date}.", { time: day({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), date: day({ day: "numeric", month: "long" }) });
}
export const gapsLine = g => (g?.pages?.length ? t("Pages not read: {pages}.", { pages: g.pages.length > 30 ? `${g.pages.slice(0, 30).join(", ")} …` : g.pages.join(", ") }) : "");
export const gapCostLine = g => t("Reading these again needs about {calls} model calls. Nothing is sent until you confirm.", { calls: g.total });
export const readingLine = e => (e?.page ? t("Reading page {page} of {of}.", { page: e.page, of: e.of }) : "");
// What was read of one upload. Older uploads recorded characters; files now record pages.
// A paused upload: why, and when it will be read again, in the learner's own time zone.
export const PAUSED_LINE = "Paused: today's allowance for the study agents is used up. This file will be retried after it resets.";
export function resetLine(at, zone, now = Date.now()) {
  if (!at) return ""; const z = zone || "Asia/Kolkata", day = o => new Intl.DateTimeFormat(o.month === "long" ? locale() : "en-GB", { timeZone: z, ...o }).format(new Date(at));
  const sameDay = day({ year: "numeric", month: "2-digit", day: "2-digit" }) === new Intl.DateTimeFormat("en-GB", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  return t(sameDay ? "Resets at {time} today." : "Resets at {time} on {date}.", { time: day({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), date: day({ day: "numeric", month: "long" }) });
}
export const allowanceLine = a => (a && Number.isFinite(a.left) ? t("AI allowance left today: {left} of {total}", { left: a.left, total: a.total }) : "");
export function coverageLine(c) {
  if (!c) return "";
  const n = v => Number(v).toLocaleString("en-GB");
  // Older uploads were made when only the first 24,000 characters went to the model. That limit has been raised; a new upload is read in full.
  if (!c.unit) return c.covered < c.total ? t("Made from the first {v1} of {v2} characters, under an earlier limit. Add it again to read all of it.", { v1: n(c.covered), v2: n(c.total) }) : "";
  const missed = c.routes?.failed || 0, parts = [];
  if (c.covered < c.total) parts.push(t("Read {v1} of {v2} {units}.", { v1: n(c.covered), v2: n(c.total), units: t(c.unit + "s") }));
  if (c.note) parts.push(said(c.note));
  if (missed) parts.push(c.reasons?.[0]?.why ? t(missed > 1 ? "{n} could not be read ({unit} {page}: {why}, and others). Try again reads only those." : "{n} could not be read ({unit} {page}: {why}). Try again reads only those.", { n: n(missed), unit: t(c.unit), page: c.reasons[0].n, why: said(c.reasons[0].why) }) : t("{n} could not be read. Try again reads only those.", { n: n(missed) }));
  return parts.join(" ");
}
// A long file is written in groups; while some are not yet written, say so and what to do.
export const progressLine = p => (p && p.done < p.of ? `${t("{done} of {of} groups done.", { done: p.done, of: p.of })} ${p.error ? `${said(p.error)} ${t("Try again writes only the remaining groups.")}` : p.failed?.length ? (p.failed.every(f => f.error === "The study agents are not set up correctly.") ? "" : t("Try again writes only the remaining groups.")) : t("The rest are being written.")}` : "");
// Each group that failed, with the pages it holds and its own reason.
export const groupLines = (p, unit) => (p && p.done < p.of ? p.failed || [] : []).map(f => (unit === "page" ? t("Group {n}, pages {from} to {to}: {why}", { n: f.group, from: f.from, to: f.to, why: said(f.error) }) : t("Group {n}: {why}", { n: f.group, why: said(f.error) })));
// How the pages of one upload were read: from the file's text, its layout, local OCR, or by the model.
export function routesLine(c) {
  const r = c?.routes; if (!r || !c.unit) return "";
  const words = [["local", t("from the text")], ["layout", t("with their layout")], ["ocr", t("by local text recognition")], ["model", t("by the model")]].filter(([k]) => r[k] > 0);
  return words.length > 1 || r.ocr || r.layout ? `${words.map(([k, w]) => `${Number(r[k]).toLocaleString("en-GB")} ${w}`).join(", ")}.` : "";
}

export const sourceLine = src => (!src ? "" : src.page ? t("From {v1} {page}", { v1: t(src.unit || "page"), page: src.page }) : t("Source not confirmed in your notes."));

/* ---------- Kinds of question: one option (mcq), several (msq) or a number (nat) ---------- */
export const kindOf = q => (q?.type === "msq" || q?.type === "nat" ? q.type : "mcq");
const numberFrom = v => (typeof v === "number" || String(v ?? "").trim() ? Number(v) : NaN);
export function answered(q, pick) {
  if (kindOf(q) === "msq") return Array.isArray(pick) && pick.length > 0;
  if (kindOf(q) === "nat") return Number.isFinite(numberFrom(pick));
  return pick !== null && pick !== undefined;
}
// Marked here to show the result at once; the server marks the paper again from its own copy of the key.
export function judge(q, pick) {
  if (!answered(q, pick)) return false;
  if (kindOf(q) === "msq") return pick.length === q.answer.length && pick.every(x => q.answer.includes(x));
  if (kindOf(q) === "nat") { const x = numberFrom(pick); return x >= q.answer.min && x <= q.answer.max; }
  return pick === q.answer;
}
// An answer in words: "B", "A and C", or "9.7 to 9.9 m/s^2".
export function answerText(q, value = q.answer) {
  if (kindOf(q) === "msq") { return list([...value].sort().map(letter)); }
  if (kindOf(q) === "nat") return `${typeof value === "object" ? (value.min === value.max ? value.min : t("{from} to {to}", { from: value.min, to: value.max })) : value}${q.unit ? " " + q.unit : ""}`;
  return letter(value);
}
