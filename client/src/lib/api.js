// The sign-in itself is an HttpOnly cookie set by the server, so no script on the page can read it. Only the signed-in profile
// (name, exam, language) is kept here, to draw the screens; it holds nothing that can be used to sign in.
import { said, t } from "./i18n.js";
const USER = "ff.user", LEGACY = ["ff.token"];
try { LEGACY.forEach(k => localStorage.removeItem(k)); } catch { /* storage is unavailable */ }
export const session = {
  user() { try { return JSON.parse(localStorage.getItem(USER)); } catch { return null; } },
  set(u) { localStorage.setItem(USER, JSON.stringify(u)); },
  clear() { localStorage.removeItem(USER); },
  // Ends this sign-in here at once, and tells the server so that the cookie and every other sign-in stop working. The server call does not hold up the screen.
  end() { const was = this.user(); this.clear(); if (was) fetch("/api/auth/logout", { method: "POST", headers: GUARD, keepalive: true }).catch(() => {}); },
};
// The server refuses a state-changing request that carries the cookie but not this header, which a page on another site cannot add.
const GUARD = { "x-requested-with": "focusflow" };
// A request refused with 401 while signed in means the sign-in has ended (it expired, or the account signed out elsewhere): go back to the start.
const OWN_SIGN_IN = /^\/auth\//;
export async function api(path, opts = {}) {
  const headers = { ...GUARD, ...(opts.headers || {}) }, init = { ...opts, headers, credentials: "same-origin" }, before = session.user();
  if (opts.json) { headers["content-type"] = "application/json"; init.body = JSON.stringify(opts.json); }
  // Reading is safe to repeat, so a dropped connection or a restarting server is tried twice more before it is shown.
  const again = !init.method || init.method === "GET" ? [300, 900] : [];
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch("/api" + path, init); } catch { r = null; }
    if ((r && ![502, 503, 504].includes(r.status)) || i >= again.length) break;
    await new Promise(done => setTimeout(done, again[i]));
  }
  if (!r) throw new Error(t("The server could not be reached. Check that it is running, then try again."));
  const d = await r.json().catch(() => null);
  if (r.status === 401 && before && !OWN_SIGN_IN.test(path) && session.user()) { session.clear(); try { sessionStorage.setItem("ff.ended", "1"); } catch { /* the sign-in form is shown */ } location.hash = ""; location.reload(); throw new Error(t("Your sign-in has ended. Sign in again to continue.")); }
  if (!r.ok) throw Object.assign(new Error(said(d?.error) || t("The server returned status {status}.", { status: r.status })), { status: r.status, code: d?.code, retryAfter: Number(r.headers.get("retry-after")) || undefined });
  return d;
}
