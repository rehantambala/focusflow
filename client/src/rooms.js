// One socket for the whole signed-in session, so a study room stays joined while the learner moves between pages.
import { io } from "socket.io-client";
let sock = null, room = null, state = { room: null, members: [], messages: [] }; const subs = new Set();
const emit = () => subs.forEach(f => f({ ...state, connected: !!sock?.connected }));
function socket() {
  if (sock) return sock;
  sock = io(); // the sign-in cookie goes with the connection
  sock.on("room:state", s => { if (s.room === room) { state = { ...s, messages: state.messages, endsAt: s.timer ? Date.now() + s.timer * 1000 : 0 }; emit(); } });
  sock.on("room:message", m => { if (m.room === room) { state = { ...state, messages: [...state.messages, m].slice(-30), limited: false }; emit(); } });
  sock.on("room:limit", () => { state = { ...state, limited: true }; emit(); });
  sock.on("connect", () => { if (room) sock.emit("room:join", room); emit(); }); sock.on("disconnect", emit);
  return sock;
}
export const currentRoom = () => room || localStorage.getItem("ff.room");
export const myKey = () => (sock?.id || "").slice(0, 8);
export const validRoom = c => /^[A-Za-z0-9_-]{1,40}$/.test(c);
export function join(code) { room = code; localStorage.setItem("ff.room", code); state = { room: code, members: [], messages: [] }; const s = socket(); if (s.connected) s.emit("room:join", code); emit(); }
export function leave() { if (room) sock?.emit("room:leave", room); room = null; localStorage.removeItem("ff.room"); state = { room: null, members: [], messages: [] }; emit(); }
export function share(done, total) { if (room && sock?.connected) sock.emit("room:progress", room, { done, total }); }
export function subscribe(f) { subs.add(f); f({ ...state, connected: !!sock?.connected }); return () => subs.delete(f); }
export function resume() { const c = localStorage.getItem("ff.room"); if (c && !room && validRoom(c)) join(c); }
export function close() { sock?.disconnect(); sock = null; room = null; state = { room: null, members: [], messages: [] }; }
export function say(text) { if (room && sock?.connected) sock.emit("room:message", room, text); }
export function setTimer(minutes) { if (room && sock?.connected) sock.emit("room:timer", room, minutes); }
