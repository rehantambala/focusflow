import { useEffect, useState } from "react"; import { t } from "../lib/i18n.js"; import { Fail } from "../ui/parts.jsx"; import { create as createRoom, join as joinRoom, leave as leaveRoom, resume as resumeRoom, myKey, subscribe as watchRoom, validRoom, say, setTimer } from "../lib/rooms.js"; import { Go, Screen } from "../ui/screen.jsx"; import StateCard from "../ui/StateCard.jsx";

/* ---------- Study room ---------- */
// Finished items as tally marks: four strokes, and the fifth across them. The number beside them says the same.
const Tally = ({ n }) => { const k = Math.min(Math.max(0, n | 0), 60); return (<span className="tal" aria-hidden="true">{Array.from({ length: Math.ceil(k / 5) }, (_, g) => { const c = Math.min(5, k - g * 5); return (<svg key={g} viewBox="0 0 46 34">{[0, 1, 2, 3].slice(0, c).map(i => <path key={i} d={`M${7 + i * 10} 3l-2 28`} />)}{c === 5 && <path d="M1 27L44 7" />}</svg>); })}</span>); };
// A row for each person, in the order the server gives, with how many items of their session they have finished.
export const Members = ({ members, me }) => (<ul className="mem">{members.map((m, i) => <li key={i} data-me={m.k === me || undefined}><span>{m.k === me ? t("{name} (you)", { name: m.name }) : m.name}</span><span className="mem-n">{m.total > 0 && <Tally n={m.done} />}<b>{m.total ? t("{right} of {n}", { right: m.done, n: m.total }) : t("Not in a session")}</b></span></li>)}</ul>);
function Timer({ endsAt }) {
  const [now, setNow] = useState(() => Date.now()), left = Math.max(0, Math.round(((endsAt || 0) - now) / 1000));
  useEffect(() => { if (!endsAt) return; setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [endsAt]);
  return left > 0 ? <><div className="cap clock" role="timer">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</div><div className="row"><Go tone="out" onClick={() => setTimer(0)}>{t("Stop timer")}</Go></div></>
    : <><p>{t("Everyone in the room sees the same clock.")}</p><div className="row">{[25, 50].map(m => <Go key={m} tone={m === 25 ? "" : "out"} onClick={() => setTimer(m)}>{t("Start {m} minutes", { m })}</Go>)}</div></>;
}
// Messages are passed on by the server and kept nowhere.
function Talk({ st }) {
  const [text, setText] = useState(""), mine = myKey();
  return (<><h3>{t("Messages")}</h3><ul className="talk" aria-live="polite">{(st.messages || []).map((m, i) => <li key={i}><strong>{m.k === mine ? t("{name} (you)", { name: m.name }) : m.name}:</strong> {m.text}</li>)}</ul>
    <form className="field" onSubmit={e => { e.preventDefault(); if (text.trim()) { say(text); setText(""); } }}><label className="fd" htmlFor="rm">{t("Message to the room")}</label><input id="rm" className="in" value={text} maxLength={200} onChange={e => setText(e.target.value)} autoComplete="off" aria-describedby="rmh" />
      <p id="rmh" className="help" role="status">{st.limited ? t("Too many at once. Wait a few seconds and try again.") : t("Messages are not stored. Everyone in the room can read them.")}</p><div className="row"><Go type="submit" disabled={!text.trim()}>{t("Send")}</Go></div></form></>);
}
export default function Rooms() {
  const [code, setCode] = useState(""), [label, setLabel] = useState(""), [st, setSt] = useState({ room: null, members: [], connected: false }), [err, setErr] = useState(""), [none, setNone] = useState(false), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { resumeRoom(); return watchRoom(setSt); }, []); useEffect(() => { if (!copied) return; const id = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(id); }, [copied]);
  const run = async f => { setErr(""); setBusy(true); try { await f(); } catch (x) { if (x.status === 404) setNone(true); else setErr(x.message); } setBusy(false); };
  const go = e => { e.preventDefault(); if (!validRoom(code)) return setErr(t("Enter the 10-character room code, using letters and numbers.")); run(async () => { await joinRoom(code); setCode(""); }); };
  const make = e => { e.preventDefault(); run(async () => { await createRoom(label.trim()); setLabel(""); }); }, copy = async () => { try { await navigator.clipboard.writeText(st.room); setCopied(true); } catch { setCopied(false); } };
  if (none) return (<StateCard alert on="room" title={t("No room has this code")} line={t("Check the ten characters with your friend.")} text={t("A code uses capital letters and numbers. The room may be full, or it may have closed.")} action={<Go className="big" onClick={() => { setNone(false); requestAnimationFrame(() => document.getElementById("r")?.focus()); }}>{t("Enter the code again")}</Go>} />);
  return (<Screen title={t("Study room")} method="rooms" note={t("Names, counts and short messages are shared, never answers. The list is alphabetical, not a ranking.")}>
    {st.room && <div className="two"><section className="box"><h2 className="ser">{st.name || t("Your room")}</h2><p role="status">{st.connected ? t("Connected.") : t("Reconnecting…")}{st.members.length === 1 && ` ${t("Only you are here so far. Share the room code with a friend. ")}`}</p><Members members={st.members} me={myKey()} /><Talk st={st} /></section>
      <section className="box"><h2 className="ser">{t("Shared timer")}</h2><Timer endsAt={st.endsAt} /><p className="rm-c">{t("Room code")}<b>{st.room}</b></p><div className="row"><button type="button" className="lk" onClick={copy}>{copied ? t("Room code copied") : t("Copy room code")}</button><button type="button" className="lk" onClick={leaveRoom}>{t("Leave room")}</button><a className="lk" href="#app/session">{t("Start a session")}</a></div></section></div>}
    <div className="setg"><form className="box" onSubmit={make} noValidate><h2 className="ser">{t("Make a room")}</h2><label htmlFor="rl" className="fd">{t("Room label (optional)")}</label><input id="rl" className="in" value={label} maxLength={40} onChange={e => setLabel(e.target.value)} autoComplete="off" aria-describedby="rlh" /><p id="rlh" className="help">{t("A code is made for the room. Share it only with people you want to study with. The label is only a name; it is not the code.")}</p>
      <div className="row"><Go type="submit" disabled={busy}>{t("Make room")}</Go></div></form>
      <form className="box" onSubmit={go} noValidate><h2 className="ser">{st.room ? t("Join another room") : t("Join a room")}</h2><label htmlFor="r" className="fd">{t("Room code")}</label><input id="r" className="in" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" aria-describedby="rh" /><p id="rh" className="help">{t("Enter the code a friend shared with you. Only people who have the code can join.")}</p>
        {err && <Fail m={err} />}<div className="row"><Go type="submit" disabled={busy}>{t("Join room")}</Go></div></form></div></Screen>);
}
