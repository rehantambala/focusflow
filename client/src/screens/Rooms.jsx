import { useEffect, useState } from "react";
import { t } from "../lib/i18n.js";
import { Fail } from "../ui/parts.jsx";
import { create as createRoom, join as joinRoom, leave as leaveRoom, resume as resumeRoom, myKey, subscribe as watchRoom, validRoom, say, setTimer } from "../lib/rooms.js";
import { Ticket } from "../ui/ui.jsx";
import { useGround } from "../lib/hooks.js"; import { Chip, Screen } from "../ui/screen.jsx";

/* ---------- Rooms ---------- */
// The room's shared timer and its messages. Messages are passed on by the server and kept nowhere.
function RoomTalk({ st }) {
  const [text, setText] = useState(""), [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!st.endsAt) return; const t = setInterval(() => setNow(Date.now()), 1000); setNow(Date.now()); return () => clearInterval(t); }, [st.endsAt]);
  const left = Math.max(0, Math.round(((st.endsAt || 0) - now) / 1000)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (<div style={{ marginTop: 24 }}><h2 className="lab acc">{t("Shared timer")}</h2>
    <div className="row" style={{ marginTop: 6 }}>{left > 0 ? <><span className="N rm-t" role="timer">{clock}</span><button type="button" className="lk" onClick={() => setTimer(0)}>{t("Stop timer")}</button></>
      : [25, 50].map(m => <button type="button" className="lk" key={m} onClick={() => setTimer(m)}>{t("Start {m} minutes", { m: m })}</button>)}</div>
    <h2 className="lab acc" style={{ marginTop: 18 }}>{t("Messages")}</h2>
    <ul className="rule" aria-live="polite" style={{ marginTop: 4 }}>{(st.messages || []).map((m, i) => <li key={i}><strong>{m.k === myKey() ? t("{name} (you)", { name: m.name }) : m.name}:</strong> {m.text}</li>)}</ul>
    <form className="field" onSubmit={e => { e.preventDefault(); if (text.trim()) { say(text); setText(""); } }}><label className="fd" htmlFor="rm">{t("Message to the room")}</label>
      <input id="rm" className="in" value={text} maxLength={200} onChange={e => setText(e.target.value)} autoComplete="off" /><button type="submit" className="lk" disabled={!text.trim()}>{t("Send")}</button></form>
    <p className="small" role="status">{st.limited ? t("Too many at once. Wait a few seconds and try again.") : t("Messages are not stored. Everyone in the room can read them.")}</p></div>);
}
// A lane for each person, in the order the server gives. The marker is how far through their session they are; the words say the same.
export const Lanes = ({ members, me }) => (<ul className="lanes">{members.map((m, i) => <li key={i} className="lane" data-me={m.k === me || undefined}><b>{m.k === me ? t("{name} (you)", { name: m.name }) : m.name}</b><span className="lane-r" aria-hidden="true">{m.total > 0 && <i style={{ "--p": Math.min(1, m.done / m.total) }}>{m.done}</i>}</span><span>{m.total ? t("{right} of {n}", { right: m.done, n: m.total }) : t("Not in a session")}</span></li>)}</ul>);
function Rooms() {
  useGround("cream");
  const [code, setCode] = useState(""), [label, setLabel] = useState(""), [st, setSt] = useState({ room: null, members: [], connected: false }), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { resumeRoom(); return watchRoom(setSt); }, []);
  const run = async f => { setErr(""); setBusy(true); try { await f(); } catch (x) { setErr(x.message); } setBusy(false); };
  const go = e => { e.preventDefault(); if (!validRoom(code)) return setErr(t("Enter the 10-character room code, using letters and numbers.")); run(async () => { await joinRoom(code); setCode(""); }); };
  const make = e => { e.preventDefault(); run(async () => { await createRoom(label.trim()); setLabel(""); }); };
  const copy = async () => { try { await navigator.clipboard.writeText(st.room); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };
  const Make = <form className="box" onSubmit={make} noValidate><h2 className="lab acc">{t("Make a room")}</h2><label htmlFor="rl" className="fd" style={{ marginTop: 6 }}>{t("Room label (optional)")}</label>
    <input id="rl" className="in" value={label} maxLength={40} onChange={e => setLabel(e.target.value)} autoComplete="off" aria-describedby="rlh" /><p id="rlh" className="help" style={{ marginTop: 6 }}>{t("A code is made for the room. Share it only with people you want to study with. The label is only a name; it is not the code.")}</p>
    <div className="tk-wrap" style={{ marginTop: 20 }}><Ticket type="submit" disabled={busy}>{t("Make room")}</Ticket></div></form>;
  const Join = <form className="box" onSubmit={go} noValidate><h2 className="lab acc">{st.room ? t("Join another room") : t("Join a room")}</h2><label htmlFor="r" className="fd" style={{ marginTop: 6 }}>{t("Room code")}</label>
    <input id="r" className="in" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" aria-describedby="rh" /><p id="rh" className="help" style={{ marginTop: 6 }}>{t("Enter the code a friend shared with you. Only people who have the code can join.")}</p>
    {err && <div style={{ marginTop: 10 }}><Fail m={err} /></div>}<div className="tk-wrap" style={{ marginTop: 20 }}><Ticket type="submit" disabled={busy}>{t("Join room")}</Ticket></div></form>;
  return (<Screen ground="amber" title={t("Rooms")} method="rooms" chips={<Chip tone="cream">{t("Names, counts and short messages are shared, never answers")}</Chip>}>
    {!st.room && <p>{t("Study alongside friends. Everyone in a room sees how many items the others have finished, a shared timer and short messages.")}</p>}
    <div className="set">{st.room && <section className="box"><h2 className="lab acc">{t("Room:")}{" "}{st.name || st.room}</h2><p className="small">{st.connected ? t("Connected.") : t("Reconnecting…")} {t("Room code:")} <strong className="N">{st.room}</strong></p>
      <Lanes members={st.members} me={myKey()} />
      <p role="status" className="small" style={{ marginTop: 16 }}>{st.members.length === 1 ? t("Only you are here so far. Share the room code with a friend. ") : ""}{t("Members are listed alphabetically, never ranked. Your name, your count and anything you write here are shared, never your answers. Leave at any time.")}</p><RoomTalk st={st} />
      <div className="row" style={{ marginTop: 12 }}><a className="lk" href="#app/session">{t("Start a session")}</a><button type="button" className="lk" onClick={copy}>{copied ? t("Room code copied") : t("Copy room code")}</button><button type="button" className="lk" onClick={leaveRoom}>{t("Leave room")}</button></div></section>}
      {st.room ? <div className="stack" style={{ "--g": "34px" }}>{Make}{Join}</div> : <>{Make}{Join}</>}</div></Screen>);
}

export default Rooms;
