// The invite codes of study rooms, held in memory. A code lives a day at most, and is dropped once its room has been empty for over an hour.
// A full registry is pruned, and then gives up the room empty the longest, so that only rooms with people in them can fill it. No model, database or sockets.
export function roomCodes({ max, occupied, ttl = 86400e3, idle = 3600e3, now = Date.now }) {
  const codes = new Map(); // code -> { name, at, emptySince }; emptySince is null while someone is in the room
  const expired = k => now() - k.at > ttl;
  const prune = () => { for (const [c, k] of codes) if (expired(k) || (!occupied(c) && now() - k.emptySince > idle)) codes.delete(c); };
  const get = code => { const k = codes.get(code); if (k && expired(k)) return void codes.delete(code); return k; };
  return {
    get, prune,
    has: code => !!get(code),
    add(code, name) {
      if (codes.size >= max) prune();
      if (codes.size >= max) { let pick, since = Infinity; for (const [c, k] of codes) if (!occupied(c) && k.emptySince < since) [pick, since] = [c, k.emptySince]; if (!pick) return false; codes.delete(pick); }
      const at = now(); codes.set(code, { name, at, emptySince: at }); return true;
    },
    joined(code) { const k = get(code); if (k) k.emptySince = null; },
    emptied(code) { const k = get(code); if (k) k.emptySince = now(); },
    start: every => setInterval(prune, every).unref(), // pruning alone does not keep the process alive
    get size() { return codes.size; }
  };
}
