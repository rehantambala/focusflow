// The one dropdown of the app: a button that opens a list, by the ARIA combobox pattern. The focus stays on the button, and the list lies above everything else on the page.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"; import { keyTo, placeOf, typedTo } from "../lib/listkeys.js";

const OPENS = ["Enter", " ", "ArrowDown", "ArrowUp"];
// options: [value, words, second line if any]. labelledby: the id of the visible label. onChange(value, event), the value as it was given.
export default function Select({ id, labelledby, describedby, value, options, onChange }) {
  const own = useId(), list = `${own}l`, [open, setOpen] = useState(false), [at, setAt] = useState(0), [place, setPlace] = useState(null), box = useRef(), field = useRef(), pop = useRef(), typed = useRef({ text: "", on: 0 });
  const chosen = Math.max(0, options.findIndex(([v]) => v === value)), words = options.map(o => o[1]), lines = options.map(o => o[2] || "").join("|"), show = () => { setAt(chosen); setOpen(true); }, close = () => setOpen(false);
  const choose = (i, e) => { close(); field.current.focus({ preventScroll: true }); if (options[i][0] !== value) onChange(options[i][0], e); };
  useLayoutEffect(() => {
    if (!open) return setPlace(null); const el = pop.current; try { el.showPopover?.(); } catch { /* already shown */ }
    const put = () => { const r = field.current.getBoundingClientRect(), bar = document.querySelector(".nbar")?.getBoundingClientRect().bottom ?? 0; if (r.bottom < bar || r.top > innerHeight) return close(); const room = document.documentElement.clientWidth; el.style.width = `${Math.min(r.width, room - 16)}px`; setPlace(placeOf(r, el.scrollHeight + 6, { width: room, height: innerHeight, top: bar })); };
    const moved = e => e.target !== el && put(), away = e => { if (!box.current.contains(e.target)) close(); };
    put(); addEventListener("scroll", moved, true); addEventListener("resize", put); document.addEventListener("pointerdown", away);
    return () => { removeEventListener("scroll", moved, true); removeEventListener("resize", put); document.removeEventListener("pointerdown", away); };
  }, [open, lines]); // the second lines may arrive while the list is open
  useLayoutEffect(() => { const el = pop.current, o = el?.children[at]; if (!place || !o) return; if (o.offsetTop < el.scrollTop) el.scrollTop = o.offsetTop; else if (o.offsetTop + o.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = o.offsetTop + o.offsetHeight - el.clientHeight; }, [at, place]);
  useEffect(() => { if (open && at >= options.length) setAt(options.length - 1); }, [open, options.length]);
  function keys(e) {
    if (e.ctrlKey || e.metaKey || (e.altKey && !OPENS.includes(e.key))) return;
    if (!open) { if (OPENS.includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === "Tab") return close(); if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
    const now = Date.now(), t = typed.current, letter = e.key.length === 1 && (e.key !== " " || (t.text && now - t.on < 700));
    if (!letter && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return choose(at, e); }
    if (letter) { e.preventDefault(); t.text = (now - t.on < 700 ? t.text : "") + e.key.toLowerCase(); t.on = now; return setAt(typedTo(t.text, at, words)); }
    const to = keyTo(e.key, at, words); if (to !== null) { e.preventDefault(); setAt(to); }
  }
  return (<span className="sel-w" ref={box}><button type="button" className="sel" id={id} ref={field} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? list : undefined} aria-activedescendant={open ? `${list}-${at}` : undefined} aria-labelledby={labelledby} aria-describedby={describedby} data-value={String(value)} onClick={() => (open ? close() : show())} onKeyDown={keys}>
      <span>{words[chosen]}</span><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2.5 6C5 7.5 7.5 10 9 12.5C10.5 10 13 7.5 15.5 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
    {open && <ul className="sel-l" id={list} ref={pop} popover="manual" role="listbox" aria-labelledby={labelledby} data-up={place?.up || undefined} style={place ? { width: place.width, left: place.left, top: place.top, maxHeight: place.maxHeight } : { visibility: "hidden" }}>
      {options.map(([v, name, more], i) => <li key={String(v)} id={`${list}-${i}`} role="option" aria-selected={i === chosen} data-at={i === at || undefined} onPointerDown={e => e.preventDefault()} onPointerMove={() => i !== at && setAt(i)} onClick={e => choose(i, e)}>
        <span>{i === chosen ? <span className="hl">{name}</span> : name}{more && <small>{more}</small>}</span>{i === chosen && <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 11C5 12.5 6.5 14.5 7.5 16.5C10 11 13 7 17.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}</li>)}</ul>}</span>);
}
