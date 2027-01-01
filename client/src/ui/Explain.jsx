import { api } from "../lib/api.js"; import { said, t } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { longDay } from "../lib/dates.js"; import { Fail } from "./parts.jsx"; import { Box } from "./screen.jsx"; import Md from "./Md.jsx";
// What the Analyst found and what the Planner put in order. The server has checked every topic and date of it and kept the minutes, the free days and the exam date.
export const askAgents = attempt => api("/plan/explain", { method: "POST", json: attempt ? { attempt } : {} });
const Rows = ({ rows }) => <ul className="tasks">{rows.map((x, i) => <li key={i}><b>{x.date ? `${longDay(x.date)}: ` : ""}{said(x.topic)}</b> <span><Md inline>{x.reason}</Md></span></li>)}</ul>;
export const Agreed = ({ found, order }) => <>{found.length > 0 && <><h3>{t("Found by the Analyst")}</h3><Rows rows={found} /></>}{order.length > 0 && <><h3>{t("Rescheduled by the Planner")}</h3><Rows rows={order} /></>}</>;
export const ByApp = ({ children }) => <><h3>{t("Worked out by the app")}</h3><p>{children}</p></>;
// After a mock test: asked for once the marks and the plan are saved and shown, so a failure here takes nothing away.
export function Explained({ attempt, weak }) {
  const s = useAsync(() => (weak ? askAgents(attempt) : Promise.resolve(null)), []);
  return (<Box title={t("Who decided your plan")}>{s.error ? <><ByApp>{t("The plan made by the app stands. The Analyst and the Planner changed nothing.")}</ByApp><Fail m={s.error} retry={s.retry} /></>
    : <div role="status">{s.loading ? <p>{t("The Analyst and the Planner are looking at your plan. The plan made by the app is already saved.")}</p> : s.data ? <Agreed {...s.data} /> : <ByApp>{t("No weak topic was found, so the order of your topics is the app’s own.")}</ByApp>}</div>}</Box>);
}
