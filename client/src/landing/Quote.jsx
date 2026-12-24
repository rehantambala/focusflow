// The quotation of the day with its author's portrait, or the drawing where there is no portrait. The entry changes at midnight in India.
import { useEffect, useState } from "react"; import { STEP, delayFor } from "../theme/fx.js";
import { quoteFor, sourceText } from "./quotes.js"; import { t } from "../lib/i18n.js";

const DAY = 864e5, src = name => `${import.meta.env.BASE_URL}authors/${name}`, large = name => name.replace(".webp", "@2x.webp");
const srcSet = name => `${src(name)} 480w, ${src(large(name))} 960w`, SIZES = "220px";

export default function Quote({ drawing }) {
  const [q, setQ] = useState(() => quoteFor()), [old, setOld] = useState(null), [hidden, setHidden] = useState(false);
  useEffect(() => {
    const check = () => { setHidden(document.hidden); const next = quoteFor();
      setQ(now => { if (next.id === now.id) return now; setOld(now); return next; }); };
    const timer = setInterval(check, 30e3); document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);
  useEffect(() => { if (!old) return; const id = setTimeout(() => setOld(null), 700); return () => clearTimeout(id); }, [old]);
  // Tomorrow's portrait is fetched ahead, so that midnight does not show a gap.
  useEffect(() => { const next = quoteFor(new Date(Date.now() + DAY)); if (next.portrait) { const i = new Image(); i.sizes = SIZES; i.srcset = srcSet(next.portrait); } }, [q]);
  // The words rise one after another, a long quotation faster, so that none takes more than 1.4 seconds to begin. Then the line under the author is drawn.
  const words = q.text.split(" "), wait = i => delayFor(i, words.length, STEP, 1400) + "ms";

  return (<div className={"qp" + (hidden ? " paused" : "")} key={q.id}>
    {q.portrait ? <div className="pt-hold">
      {old?.portrait && <div className="pt pt-old" aria-hidden="true"><img src={src(old.portrait)} alt="" width="480" height="600" /></div>}
      <figure className="pt"><div className="pt-clip"><img src={src(q.portrait)} srcSet={srcSet(q.portrait)} sizes={SIZES} alt={t("Portrait of {author}", { author: q.author })} width="480" height="600" decoding="async" /></div></figure>
    </div> : drawing}
    <blockquote style={{ "--end": wait(words.length - 1) }}>
      <p>{"“"}{words.map((w, i, all) => <span key={i}><span className="qw" style={{ "--w": wait(i) }}><span>{w}</span></span>{i < all.length - 1 ? " " : ""}</span>)}{"”"}</p>
      <footer><span className="qa">{q.author}</span> <span className="qy">{q.years}</span></footer>
      <div className="fine qs">{sourceText(q)}</div>
      <div className="fine">{q.portrait ? t("Portrait: {credit}, {licence}.", { credit: q.credit, licence: q.licence }) : t("The quote changes each day. The drawing is a fictional character, not a portrait of the author.")}</div>
    </blockquote>
  </div>);
}
