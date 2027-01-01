import { api } from "../lib/api.js"; import { t } from "../lib/i18n.js"; import { useAsync } from "../lib/hooks.js"; import { Fail } from "./parts.jsx"; import { Box } from "./screen.jsx"; import Md from "./Md.jsx";
// The Analyst's turn and the Planner's: words about figures and days worked out in code. They change nothing.
export const askWhy = () => api("/plan/explain", { method: "POST", json: {} });
export const Turns = ({ turns }) => turns.map(x => <p key={x.who} style={{ marginTop: 8 }}><strong>{t(x.who)}.</strong> <Md inline>{x.text}</Md></p>);
// After a mock test: asked for once the marks and the plan are saved and shown, so a failure here takes nothing away.
export function Explained() {
  const s = useAsync(askWhy, []);
  return (<Box title={t("Your plan, explained by the AI")}>{s.error ? <Fail m={s.error} retry={s.retry} /> : <div role="status">{s.loading ? <p>{t("Writing the explanation…")}</p> : <Turns turns={s.data.turns} />}</div>}</Box>);
}
