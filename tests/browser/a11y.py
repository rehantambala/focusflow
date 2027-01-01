"""axe-core on the main screens in both themes. Fails on any serious or critical finding. The landing and set-up screens have no
evening colours by design; they are checked with the preference both ways all the same.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/a11y.py"""
import json, os, pathlib, re, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, PRACTICE, check_answer, finished, fixtures, user

AXE = (pathlib.Path(__file__).parents[2] / "client/node_modules/axe-core/axe.min.js").read_text()
RUN = """async src => { (0, eval)(src); const a = await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] });
  return { bad: a.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id + ' ' + v.nodes[0].target.join(' ')), minor: a.violations.length }; }"""
new = dict(user()); new.pop("examDate")
SCREENS = [("landing", "", None, ".land"), ("onboarding", "", new, "form"), ("today", "#app/today", user(), ".wkx"), ("done", "#app/today?done", user(), ".stats"), ("exam day", "#app/today", user(0), ".sun"), ("exam eve", "#app/today", user(1), ".dk .tk"), ("exam passed", "#app/today", user(-5), ".tasks"), ("session", "#app/session?new=1&minutes=25&mode=both", user(), ".sheet"),
           ("answer", "#app/session", user(), ".q .ops"), ("result", "#app/session", user(), ".q .ops"),
           ("test", "#app/test", user(), ".ops"), ("heatmap", "#app/progress", user(), ".heat"), ("settings", "#app/settings", user(), "h1"), ("methods", "#app/methods", user(), ".mc"), ("accept", "", user() | {"accepted": False}, ".csn"), ("plan", "#app/plan", user(), ".days"), ("materials", "#app/materials", user(), ".mrow"), ("check", "#app/check?deck=d1", user(), "#read"), ("rooms", "#app/rooms", user(), ".mth"), ("notebook", "#app/notebook", user(), ".bk"), ("ask", "#app/ask", user(), "#ask-q"), ("practice", "#app/practice", user(), ".rw"), ("red sheet", "#app/red-sheet", user(), ".rs")]
PUBLIC = [(name, "#" + name, None, ".pub h1") for name in re.findall(r'"(\w+)"', re.search(r"const NAMES = \[(.*?)\]", (pathlib.Path(__file__).parents[2] / "client/src/lib/pages.js").read_text())[1])]; SCREENS += PUBLIC
# One theme can be named, and a share of the screens ("1/2", "2/2"), so that scripts/verify.mjs runs them side by side. The shares together are every screen.
share = next((a for a in sys.argv[1:] if "/" in a), "1/1"); nth, of = map(int, share.split("/")); SCREENS = SCREENS[nth - 1::of]
THEMES = tuple(a for a in sys.argv[1:] if "/" not in a) or ("off", "on")
print(f"screens to check: {len(SCREENS) * len(THEMES)}", flush=True)   # read by scripts/verify.mjs
failed = 0
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for theme in THEMES:
        for name, route, who, ready in SCREENS:
            c = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
            stored = f"localStorage.setItem('ff.evening','{theme}');" + (f"localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});" if who else "")
            c.add_init_script(stored + (PRACTICE if ready == ".q .ops" else ""))
            if who: c.route("**/api/**", finished if name == "done" else fixtures)
            else: c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
            c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
            p = c.new_page(); p.goto(BASE + route); p.wait_for_selector(ready); p.wait_for_timeout(1200)
            if name == "ask": p.locator("#ask-q").fill("What prevents deadlock?"); p.keyboard.press("Enter"); p.locator(".ask-p summary").click()
            if name == "answer": p.locator(".ops .op").first.click()
            if name == "result":
                check_answer(p); p.wait_for_timeout(100)
                if not p.evaluate("document.activeElement.matches('.sd h2') && /The answer is /.test(document.querySelector('.sd [aria-live=polite]').textContent)"):
                    print("the focus was lost at the verdict, or it is not announced"); failed += 1
            out = p.evaluate(RUN, AXE)
            shown = p.evaluate("document.documentElement.dataset.theme || 'day'")
            print(f"{'evening' if theme == 'on' else 'day':<8}{name:<12}{shown:<9}serious or critical: {out['bad'] or 'none'}; all findings: {out['minor']}")
            failed += len(out["bad"]); c.close()
    browser.close()
sys.exit(1 if failed else 0)
