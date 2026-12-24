// One socket for the whole signed-in session, so a study room stays joined while the learner moves between pages.
import { io } from "socket.io-client"; import { api } from "./api.js";
let sock = null, room = null, state = { room: null, members: [], messages: [] }; const subs = new Set();
const emit = () => subs.forEach(f => f({ ...state, connected: !!sock?.connected }));
function socket() {
  if (sock) return sock;
  sock = io(); // the sign-in cookie goes with the connection
  sock.on("room:state", s => { if (s.room === room) { state = { ...s, messages: state.messages, endsAt: s.timer ? Date.now() + s.timer * 1000 : 0 }; emit(); } });
  sock.on("room:message", m => { if (m.room === room) { state = { ...state, messages: [...state.messages, m].slice(-30), limited: false }; emit(); } });
  sock.on("room:limit", () => { state = { ...state, limited: true }; emit(); });
  sock.on("room:refused", () => { if (room) forget(); });
  sock.on("connect", () => { if (room) enter(room).catch(forget); emit(); }); sock.on("disconnect", emit);
  return sock;
}
export const currentRoom = () => room || localStorage.getItem("ff.room");
export const myKey = () => (sock?.id || "").slice(0, 8);
// A room is entered with a ticket from the server: the code is the key, and a ticket lasts a minute, so it is fetched again whenever the connection is made.
export const cleanCode = c => String(c || "").replace(/[\s-]/g, "").toUpperCase();
export const validRoom = c => /^[A-HJKMNP-Z2-9]{10}$/.test(cleanCode(c));
const forget = () => { room = null; localStorage.removeItem("ff.room"); state = { room: null, members: [], messages: [] }; emit(); };
const enter = async (code, ticket) => { const k = ticket || (await api("/rooms/join", { method: "POST", json: { code } })).ticket; socket().emit("room:join", k); };
const start = (code, name) => { room = code; localStorage.setItem("ff.room", code); state = { room: code, name, members: [], messages: [] }; emit(); };
export async function create(name) { const r = await api("/rooms", { method: "POST", json: { name } }); start(r.code, r.name); await enter(r.code, r.ticket); return r.code; }
export async function join(code) { const c = cleanCode(code), r = await api("/rooms/join", { method: "POST", json: { code: c } }); start(c, r.name); await enter(c, r.ticket); }
export function leave() { if (room) sock?.emit("room:leave", room); room = null; localStorage.removeItem("ff.room"); state = { room: null, members: [], messages: [] }; emit(); }
export function share(done, total) { if (room && sock?.connected) sock.emit("room:progress", room, { done, total }); }
export function subscribe(f) { subs.add(f); f({ ...state, connected: !!sock?.connected }); return () => subs.delete(f); }
export function resume() { const c = localStorage.getItem("ff.room"); if (c && !room && validRoom(c)) join(c).catch(forget); }
export function close() { sock?.disconnect(); sock = null; room = null; state = { room: null, members: [], messages: [] }; }
export function say(text) { if (room && sock?.connected) sock.emit("room:message", room, text); }
export function setTimer(minutes) { if (room && sock?.connected) sock.emit("room:timer", room, minutes); }
