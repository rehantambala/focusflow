// The invite codes of study rooms, held in memory. A code lives a day at most; once an hour old it is dropped as soon as its room is empty.
// A full registry is pruned, and then gives up its oldest empty room, so that only rooms with people in them can fill it. No model, database or sockets.
export function roomCodes({ max, occupied, ttl = 86400e3, idle = 3600e3, now = Date.now }) {
  const codes = new Map(); // code -> { name, at }, oldest first
  const expired = k => now() - k.at > ttl;
  const prune = () => { for (const [c, k] of codes) if (expired(k) || (now() - k.at > idle && !occupied(c))) codes.delete(c); };
  const get = code => { const k = codes.get(code); if (k && expired(k)) return void codes.delete(code); return k; };
  return {
    get, prune,
    has: code => !!get(code),
    add(code, name) {
      if (codes.size >= max) prune();
      if (codes.size >= max) { const oldest = [...codes.keys()].find(c => !occupied(c)); if (!oldest) return false; codes.delete(oldest); }
      codes.set(code, { name, at: now() }); return true;
    },
    start: every => setInterval(prune, every).unref(), // pruning alone does not keep the process alive
    get size() { return codes.size; }
  };
}
