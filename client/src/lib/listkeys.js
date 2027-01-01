// Where a key leads in an open list of options. Pure, so it can be tested. words: the options as they are read; typed: the letters pressed so far, in lower case.
export function keyTo(key, at, words) {
  const last = words.length - 1;
  return key === "ArrowDown" ? Math.min(last, at + 1) : key === "ArrowUp" ? Math.max(0, at - 1) : key === "Home" ? 0 : key === "End" ? last : null;
}
// The next option that begins with the letters typed. One letter pressed again moves to the one after it.
export function typedTo(typed, at, words) {
  const same = [...typed].every(c => c === typed[0]), find = same ? typed[0] : typed, from = same ? at + 1 : at;
  for (let k = 0; k < words.length; k++) { const i = (from + k) % words.length; if (words[i].toLowerCase().startsWith(find)) return i; }
  return at;
}
// The place of the list: under its field and as wide as it, above only when there is no room below. top: the lower edge of the menu bar. All in px of the window.
export function placeOf(field, want, { width, height, top = 0, gap = 6, edge = 8 }) {
  const below = height - field.bottom - gap - edge, above = field.top - top - gap - edge, up = below < Math.min(want, 180) && above > below, room = Math.max(96, up ? above : below), tall = Math.min(want, room);
  const wide = Math.min(field.width, width - 2 * edge); return { up, width: wide, left: Math.min(Math.max(edge, field.left), width - edge - wide), top: up ? field.top - gap - tall : field.bottom + gap, maxHeight: room };
}
