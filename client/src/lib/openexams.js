// The exams that a new account may choose, from the server's one setting (OPEN_EXAMS), for a page that is open to everyone. main.jsx asks for them before the landing page is drawn.
import { useEffect, useState } from "react"; import { api } from "./api.js"; import { list, t } from "./i18n.js";
export const openExams = { now: null, load: () => api("/auth/exams").then(d => (openExams.now = Array.isArray(d) ? d : null)) };
export function useOpenExams() { const [rows, set] = useState(openExams.now), [failed, setFailed] = useState(false), get = () => { setFailed(false); openExams.load().then(set, () => setFailed(true)); };
  useEffect(() => { if (!rows) get(); }, []); return { rows, failed, retry: get }; }
const SHORT = ["GATE", "JEE", "NEET"];
// "A study coach for GATE and university exams". Without the list, no exam is named.
export const coachLine = rows => { const names = (rows || []).map(r => r.exam), known = SHORT.filter(x => names.includes(x)); if (names.includes("University semester")) known.push(t("university exams"));
  return known.length ? t("A study coach for {exams}", { exams: list(known) }) : t("A study coach for Indian exams"); };
