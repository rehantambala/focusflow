// The one box of sign-up: 18 or over, and the Terms and the Privacy notice. It is never ticked beforehand. The pages open in a tab of their own, so that the form is kept.
import { t } from "../lib/i18n.js"; import { Rich } from "./ui.jsx";
const to = (href, words) => <a href={href} target="_blank" rel="noopener">{words}</a>;
export default function Consent({ on, set, ...rest }) {
  return <label className="row rm csn"><input type="checkbox" required checked={on} onChange={e => set(e.target.checked)} {...rest} /><span><Rich text={t("I am 18 or over, and I accept the {terms} and the {privacy}")} parts={{ terms: to("#terms", t("Terms")), privacy: to("#privacy", t("Privacy notice")) }} /></span></label>;
}
