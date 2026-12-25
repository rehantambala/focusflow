// Two counters keyed by an account or a network address. Keys come from outside, so they are kept in a Map and never as the fields of an object.
// The counts live in the memory of one API process. With more than one process, each would count for itself: they then need shared storage, as the
// request limits already have (RATE_LIMIT_STORE=mongo, ratestore.js).

// Places held at one time. take() returns how to give the place back, which works once, or null when the key already holds `limit`.
export function places(limit) {
  const held = new Map();
  return {
    take(key) {
      const n = held.get(key) || 0; if (n >= limit) return null;
      held.set(key, n + 1); let mine = true;
      return () => { if (!mine) return; mine = false; const left = held.get(key) - 1; if (left > 0) held.set(key, left); else held.delete(key); };
    },
    get size() { return held.size; },
  };
}

// Events in the last `ms` milliseconds. allow() counts one, or answers false when the key has had `limit` of them.
export function rate(limit, ms, now = Date.now) {
  const times = new Map(), recent = key => (times.get(key) || []).filter(t => now() - t < ms);
  return {
    allow(key) { const list = recent(key), ok = list.length < limit; if (ok) list.push(now()); times.set(key, list); return ok; },
    prune() { for (const key of times.keys()) { const list = recent(key); if (list.length) times.set(key, list); else times.delete(key); } },
    get size() { return times.size; },
  };
}
