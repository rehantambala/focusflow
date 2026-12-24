import { useEffect, useState } from "react"; import { api, session } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { useGround } from "../lib/hooks.js"; import { CARDS } from "../lib/methodcards.js"; import { methodsOf } from "../lib/methods.js"; import { Fail } from "../ui/parts.jsx"; import { Chip, Chips, Screen, Switch } from "../ui/screen.jsx";

const FROM = [["jp", "From Japan {n}"], ["ed", "Evidence-rated {n}"], ["ot", "Other {n}"]];
// Kept with the account, but nothing in the app reads them yet, and the card says so.
const WAITING = ["spacedReview", "answerFirst", "focusTimer"];
export default function Methods() {
  useGround("cream"); const [user, setUser] = useState(session.user()), [from, setFrom] = useState("all"), [msg, setMsg] = useState(""), [err, setErr] = useState(""), on = methodsOf(user);
  const keep = preferences => { const next = { ...session.user(), preferences }; session.set(next); setUser(next); };
  useEffect(() => { api("/me").then(d => d?.user?.preferences && keep(d.user.preferences), () => { /* the saved choice is shown */ }); }, []);
  async function set(id, value) { setErr(""); setMsg(""); try { keep((await api("/me/preferences", { method: "PATCH", json: { methods: { [id]: value } } })).preferences); setMsg(t("Saved")); } catch (e) { setErr(e.message); } }
  return (<Screen ground="amber" title={t("Methods")} method="methods" chips={<Chip>{t("{n} of {total} on", { n: CARDS.filter(c => on[c.id]).length, total: CARDS.length })}</Chip>} note={t("Each method says where it comes from and what the evidence is.")}>
    <Chips className="chs flt" label={t("Show methods")} value={from} onChange={setFrom} options={[["all", t("All {n}", { n: CARDS.length })], ...FROM.map(([id, words]) => [id, t(words, { n: CARDS.filter(c => c.from === id).length })])]} />
    <p className="small mg-say" role="status">{msg}</p>{err && <Fail m={err} />}
    <div className="mg">{CARDS.filter(c => from === "all" || c.from === from).map(c => <article className="box mc" key={c.id}><span className="mc-from" data-from={c.from}>{t(c.tag)}</span><h2>{t(c.name)}</h2><p>{t(c.about)}</p><p className="mc-ev"><b>{t("Evidence.")}</b> {t(c.evidence)}</p>
      {WAITING.includes(c.id) && <p className="small">{c.id === "focusTimer" ? t("Your choice is saved. The timer itself is not in the app yet.") : t("Your choice is saved. Turning it off does not change the app yet.")}</p>}
      <div className="mc-ft"><Switch on={on[c.id]} label={t(c.name)} onChange={v => set(c.id, v)} /><a className="lk" href={`#app/${c.go}`} aria-label={t("See it in the app: {name}", { name: t(c.name) })}>{t("See it in the app")}</a></div></article>)}</div></Screen>);
}
