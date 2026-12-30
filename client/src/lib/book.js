// How many mistakes are open: the number on the book in the bar. It is always the server's own count, asked for again after an answer that may change it.
import { useSyncExternalStore } from "react"; import { api } from "./api.js";
let open = null; const subs = new Set();
export const setBook = n => { open = Number.isInteger(n) ? n : null; for (const f of subs) f(); };
export const refreshBook = () => api("/mistakes?status=open").then(d => setBook(d.counts.open), () => { /* the last count stands */ });
export const useBook = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => open, () => open);
