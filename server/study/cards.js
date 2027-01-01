// The checking of a typed card answer: what can be settled here without a model, and what may be kept of a model's opinion. No database, clock or model.
import { oid } from "../core/security.js";

export const TYPED_MAX = 1000, MISSING_WORDS = 25, CHECKS = 10, VERDICTS = ["right", "partly", "wrong"]; // CHECKS: the most answers the model is asked about in one session
// The grade that goes with a verdict: Good, Hard or Again (fsrs.js). It is only suggested, and the learner may choose another.
export const SUGGESTED = { right: 2, partly: 1, wrong: 0 };

// One showing of a card in a session: the session's own id, and the place of the card in it. Null when it is not one.
export function readShowing(v) { const m = typeof v === "string" && /^([A-Za-z0-9-]{1,64}):(\d{1,3})$/.exec(v); return m ? { id: m[0], attempt: m[1] } : null; }
export const readTyped = v => (typeof v === "string" && v.length <= TYPED_MAX ? v.replace(/[^\P{Cc}\n]/gu, " ").trim() : "");

// The same words or the same number, and nothing looser: where this says no, the model is asked, so it must never say yes to two different answers. Signs (minus, brackets,
// "!", ">") change what a formula says and are kept. So is the case of a short word, because mW is not MW and Co is not CO. 9.80 and 9.8 are one number, and so are 1,000 and 1000.
const number = w => { const plain = /^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(w) ? w.replaceAll(",", "") : w; return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) && plain.replace(/\D/g, "").length <= 15 ? String(Number(plain)) : null; };
export const normal = s => String(s ?? "").normalize("NFC").replace(/[\u2212\u2010\u2011]/g, "-").replace(/\*\*|[`$]/g, "").replace(/[\u2018\u2019]/g, "'").split(/\s+/)
  .map(w => w.replace(/[.,;:?\u0964]+$/, "")).filter(Boolean).map(w => number(w) ?? (w.length > 3 && !/\d/.test(w) && w.slice(1) === w.slice(1).toLowerCase() ? w.toLowerCase() : w)).join(" ");
export const sameAnswer = (typed, answer) => { const a = normal(typed); return a !== "" && a === normal(answer); };

// A model's answer as it may be kept, or null when it is not one of the three verdicts. A right answer misses nothing.
export function readVerdict(out) {
  if (!VERDICTS.includes(out?.verdict)) return null;
  return { verdict: out.verdict, missing: out.verdict === "right" || typeof out.missing !== "string" ? "" : out.missing.replace(/\p{Cc}+/gu, " ").split(/\s+/).filter(Boolean).slice(0, MISSING_WORDS).join(" ").slice(0, 400) };
}

// A card has an id of its own, and it is named in the mistake book by its material and that id. Reading a file again makes new cards, so its words are looked for too.
export const cardIdOf = (deck, card) => `${deck}:c:${card}`;
export const cardIn = questionId => { const c = /^[a-f0-9]{24}:c:([a-f0-9]{24})$/.exec(questionId)?.[1]; return c && oid(c) ? c : null; };
export const cardAt = (cards, id, words) => (cards || []).find(c => String(c._id) === String(id)) || (cards || []).find(c => words && String(c.q ?? "").slice(0, 600) === words) || null;
