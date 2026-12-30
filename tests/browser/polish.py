"""Every screen at 320, 390, 768 and 1280 px in both themes, plus empty and error states, with the fixtures of render_screens.py.
Reports sideways overflow, words wider than their box, targets under 44 px, animations still running with reduced motion and page
errors, and saves a screenshot of each under OUT.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ OUT=/tmp/polish tests/browser/.venv/bin/python tests/browser/polish.py"""
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, OUT, PRACTICE, check_answer, finished, fixtures, notebook, user as _user

WIDTHS, THEMES = [int(w) for w in os.getenv("WIDTHS", "320 390 768 1280").split()], os.getenv("THEMES", "off on").split()  # one of each at a time, to run parts side by side
LANGUAGE = os.getenv("LANGUAGE", "English")  # English, Hindi or Telugu
FILE = {"Hindi": "hi", "Telugu": "te"}.get(LANGUAGE)
FAULT = "Something went wrong on the server. Try again."  # the key; the screen shows the language's own string for it
user = lambda: _user(lang=LANGUAGE)


def own(key):
    if not FILE: return key
    for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../client/src/lang", FILE + ".js"), encoding="utf-8"):
        if line.startswith(json.dumps(key) + ":"): return json.loads(line.split(":", 1)[1].strip().rstrip(","))
    raise SystemExit(f"no {LANGUAGE} string for {key!r}")

APP = ["today", "length", "practice", "plan", "materials", "learn", "progress", "rooms", "settings", "help", "notebook", "red-sheet", "methods", "session?new=1&minutes=25&mode=both", "test"]
CHECK = """() => { const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('dialog:not([open]), .vh, .skip'); };
  const name = e => (e.tagName + ' ' + (e.innerText || e.getAttribute('aria-label') || e.id || '')).replace(/\\s+/g, ' ').slice(0, 40);
  const out = [];
  // the words, not the drawn stroke behind them, which reaches past its box on purpose
  const past = (e, by) => { const g = document.createRange(), r = e.getBoundingClientRect(); g.selectNodeContents(e); if (e.querySelector('.sr')) return e.scrollWidth > e.clientWidth + by; return r.width > 1 && [...g.getClientRects()].some(x => x.width && (x.right > r.right + by || x.left < r.left - by)); };
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page scrolls sideways by ' + (document.documentElement.scrollWidth - innerWidth) + 'px');
  for (const e of document.querySelectorAll('h1,h2,h3,.N,.tn,.qtext,button,a')) if (vis(e) && e.clientWidth && past(e, 2) && getComputedStyle(e).overflowX !== 'auto') out.push('wider than its box: ' + name(e));
  for (const e of document.querySelectorAll('a,button,input:not([type=file]):not([type=checkbox]),select,summary,label.op')) {
    if (!vis(e) || (e.tagName === 'A' && e.closest('p,[id^=gsi]'))) continue; const r = e.getBoundingClientRect(); if (r.height < 43.5) out.push('under 44px: ' + name(e) + ' ' + Math.round(r.height)); }
  for (const h of document.querySelectorAll('h1')) if (vis(h)) { const t = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) for (const m of n.textContent.matchAll(/\\S+/g)) {
    const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1) out.push('heading word broken: ' + m[0]); } }
  for (const e of document.querySelectorAll('header a, header button')) if (vis(e) && e.getBoundingClientRect().right > innerWidth + 1) out.push('header control off the page: ' + name(e));
  const moving = document.getAnimations().filter(a => a.playState === 'running').length; if (moving) out.push(moving + ' animations running with reduced motion');
  return out; }"""
new = dict(user()); new.pop("examDate")


def empty(route, req):
    u = req.url.split("/api", 1)[1].split("?")[0]
    if u in ("/decks", "/progress", "/calibration", "/mistakes/topics"): return route.fulfill(json=[])
    if u == "/mistakes": return route.fulfill(json=notebook([]))
    if u == "/session": return route.fulfill(json={"recall": [], "mixed": [], "due": 0})
    return fixtures(route, req)


def broken(route, req): route.fulfill(status=500, json={"error": FAULT})


found = {}
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in WIDTHS:
        for theme in THEMES:
            screens = [("landing", "", None, fixtures), ("privacy", "#privacy", None, fixtures), ("setup", "", new, fixtures)]
            screens += [(h.split("?")[0], "#app/" + h, user(), fixtures) for h in APP]
            screens += [(n, "#app/session", user(), fixtures) for n in ("practice-answer", "practice-ready", "practice-wrong", "practice-right")]
            screens += [("done", "#app/today", user(), finished)]
            screens += [("empty-" + h, "#app/" + h, user(), empty) for h in ("today", "materials", "learn", "progress", "notebook", "red-sheet", "practice")]
            screens += [("error-" + h, "#app/" + h, user(), broken) for h in ("today", "materials", "progress", "notebook", "red-sheet")]
            for name, path, who, api in screens:
                c = browser.new_context(viewport={"width": width, "height": 800}, reduced_motion="reduce", has_touch=width < 500)
                c.add_init_script(f"localStorage.setItem('ff.evening','{theme}');" + (f"localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});" if who else "") + (PRACTICE if name.startswith("practice-") else ""))
                c.route("**/api/**", api if who else (lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."})))
                c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
                p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)[:120]))
                p.goto(BASE + path); p.wait_for_timeout(900)
                if name == "practice-ready": p.locator(".ops .op").nth(1).click()
                if name in ("practice-wrong", "practice-right"): check_answer(p, 1 if name == "practice-wrong" else 0)
                if name == "practice-wrong": p.locator(".sd .chp").first.click()
                issues = p.evaluate(CHECK) + ["page error: " + e for e in errors]
                if len(p.inner_text("body").strip()) < 30: issues.append("the page is nearly blank")
                if name.startswith("error-") and own(FAULT) not in p.inner_text("body") and not p.locator(".hero.msg button").count(): issues.append("the failure is not shown")
                if name in ("error-today", "error-progress") and not p.locator("h1").count(): issues.append("a failed page has no heading")
                for i in issues: found.setdefault(f"{name}: {i}", []).append(f"{width}{'e' if theme == 'on' else ''}")
                p.screenshot(path=f"{OUT}/{name}-{width}-{theme}.png", full_page=True); c.close()
    browser.close()
for k, v in sorted(found.items()): print(f"{k}  [{', '.join(v[:4])}{' …' if len(v) > 4 else ''}]")
print(len(found), "distinct findings")
sys.exit(1 if found else 0)
