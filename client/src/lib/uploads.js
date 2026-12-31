// Several files at once. Each goes in its own request, at most two are worked on at a time (the server's own limit), and each is followed by its deck id in the
// "job" events. The queue lives beside the page and not in it, so files still waiting are sent while another page is open. A reload ends it: what was sent goes on at the server.
import { io } from "socket.io-client"; import { api, session } from "./api.js";
export const AT_ONCE = 2, ENDS = ["ready", "failed", "paused", "choose", "confirm", "check"];
const SOFT = 30; // seconds to wait when a refusal names no time: the server is still busy with two files
// send(item) posts one file and resolves to { id } or { id, duplicate, title }, or rejects with the server's message, its status and retryAfter in seconds.
export function makeQueue({ send, now = Date.now, later = setTimeout, stop = clearTimeout }) {
  let items = [], held = null, timer = null, last = 0; const subs = new Set(), early = new Map();
  const tell = () => { const s = { items, held }; subs.forEach(f => f(s)); }, find = id => items.find(x => x.id === id), busy = x => x.state === "sending" || x.state === "reading";
  const put = (key, more) => { items = items.map(x => (x.key === key ? { ...x, ...more } : x)); }, drop = key => { items = items.filter(x => x.key !== key); };
  // A refusal for sending too much holds every file that waits, and loses none.
  const hold = e => { const wait = Number(e.retryAfter) > 0 ? Number(e.retryAfter) : SOFT; held = { until: now() + wait * 1000, why: e.message, timed: Number(e.retryAfter) > 0 }; stop(timer); timer = later(() => { held = null; pump(); }, wait * 1000); };
  function pump() {
    if (!held) while (items.filter(busy).length < AT_ONCE) { const x = items.find(i => i.state === "waiting"); if (!x) break; put(x.key, { state: "sending", error: "" }); one(x); }
    tell();
  }
  async function one(x) {
    try {
      const out = await send(x);
      if (out?.duplicate) put(x.key, { state: "same", title: out.title });
      else { put(x.key, { state: "reading", id: out.id, file: undefined }); const e = early.get(out.id); early.delete(out.id); if (e) event(e); }
    } catch (e) { if (e.status === 429) { put(x.key, { state: "waiting" }); hold(e); } else put(x.key, { state: "failed", error: e.message }); }
    pump();
  }
  // An event can arrive before the answer to its own request, so it is kept until the id is known. When the work has ended the deck itself says how, and the file leaves the queue.
  function event(e) {
    if (!e?.id) return; const x = find(e.id);
    if (!x) { if (items.some(i => i.state === "sending")) early.set(e.id, e); return; }
    if (ENDS.includes(e.stage)) { drop(x.key); if (held && !held.timed) { stop(timer); held = null; } } else put(x.key, { stage: e.stage, ...(e.page && { page: e.page, of: e.of }) });
    pump();
  }
  return {
    add(list) { items = [...items, ...list.map(x => ({ ...x, key: ++last, state: x.error ? "failed" : "waiting" }))]; pump(); }, event,
    remove(key) { const x = items.find(i => i.key === key); if (x && !busy(x)) { drop(key); pump(); } },
    again(key) { const x = items.find(i => i.key === key); if (x?.state === "failed") { put(key, { state: "waiting" }); pump(); } },
    // What the server holds, for events that were missed: a deck that is no longer being worked on has ended.
    settle(decks) { for (const x of items.filter(i => i.state === "reading")) { const d = decks.find(k => k._id === x.id); if (!d || d.status !== "stored") event({ id: x.id, stage: "ready" }); } },
    clear() { items = []; held = null; stop(timer); early.clear(); tell(); },
    active: () => items.some(x => busy(x) || x.state === "waiting"), subscribe(f) { subs.add(f); f({ items, held }); return () => subs.delete(f); },
  };
}

let owner = null, socket = null, check = null; const watchers = new Set(), who = () => session.user()?.email || session.user()?.id || null;
const post = x => { if (who() !== owner) { queue.clear(); return Promise.reject(Object.assign(new Error(""), { status: 0 })); } const fd = new FormData(); if (x.url) fd.append("url", x.url); else fd.append("file", x.file); if (x.every) fd.append("every", "1"); if (x.byHand) fd.append("handwritten", "1"); return api("/upload", { method: "POST", body: fd }); };
export const queue = makeQueue({ send: post });
const refresh = () => { if (queue.active()) api("/decks").then(queue.settle, () => { /* asked again */ }); };
function open() {
  if (!socket) { socket = io(); socket.on("job", e => { if (e.kind === "plan") return; queue.event(e); watchers.forEach(f => f(e)); shut(); }); socket.io.on("reconnect", refresh); }
  check ||= setInterval(() => { refresh(); shut(); }, 60_000);
}
const shut = () => { if (socket && !watchers.size && !queue.active()) { socket.disconnect(); socket = null; clearInterval(check); check = null; } };
// Files or a video address, for the account that is signed in now.
export function addUploads(list) { if (owner !== who()) { queue.clear(); owner = who(); } open(); queue.add(list); }
export function watchJobs(f) { if (owner !== who()) { queue.clear(); owner = who(); } open(); watchers.add(f); return () => { watchers.delete(f); shut(); }; }
