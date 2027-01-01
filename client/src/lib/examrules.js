// The second line of each exam in a dropdown: the kinds of question and the marking, from the server's own rules (server/study/exams.js). No figure is written here.
import { api } from "./api.js"; import { useAsync } from "./hooks.js"; import { list, t } from "./i18n.js"; import { signed } from "./session.js";
const KIND = { mcq: "one answer", msq: "several answers", nat: "a number" };
export const ruleLine = r => { if (!r) return ""; if (!r.known) return t("No fixed pattern");
  const kinds = list(r.kinds.map(k => t(KIND[k]))), head = `${kinds[0]?.toUpperCase()}${kinds.slice(1)}.`;
  const marks = r.part ? t("{right} marks; a wrong “one answer” loses {part} of them.", { right: r.right.length > 1 ? t("{a} or {b}", { a: r.right[0], b: r.right.at(-1) }) : r.right[0], part: r.part }) : t("{right} right, {wrong} wrong.", { right: signed(r.right[0]), wrong: signed(r.wrong) });
  return [head, marks, r.provisional && t("Provisional.")].filter(Boolean).join(" "); };
// The line for an exam by its name; empty until the rules are here, or if they cannot be read.
export function useExamLines() { const s = useAsync(() => api("/exams").catch(() => []), []), by = new Map((s.data || []).map(r => [r.exam, r])); return exam => ruleLine(by.get(exam)); }
