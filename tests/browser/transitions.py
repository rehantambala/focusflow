"""The movement between pages in a real browser: one stroke covers the page, the page changes under it, and the stroke leaves. Also Back and its scroll
position, focus, signing out, quick changes of mind, a hidden tab and reduced motion. The API is answered from fixtures (see render_screens.py).
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/transitions.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
HALF = 560  # as in client/src/lib/nav.js
# Every frame of a movement: the time, the stroke's phase, the page in place and the width of the document past the window.
WATCH = """async go => { const w = document.querySelector('.wipe'), out = [], t0 = performance.now(); if (go) location.hash = go; else history.back();
  while (performance.now() - t0 < 1500) { out.push([Math.round(performance.now() - t0), w.dataset.run || '', document.querySelector('main')?.dataset.route || '', document.documentElement.scrollWidth - innerWidth]); await new Promise(r => requestAnimationFrame(r)); } return out; }"""
with sync_playwright() as pw:
    b = launch(pw)
    def page(width=1280, reduced=False):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce" if reduced else "no-preference")
        c.add_init_script(f"if(!sessionStorage.set){{sessionStorage.set=1;localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','off');}}")
        c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
        p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e))); p.goto(BASE + "#app/today"); p.locator("main h1").wait_for(); p.wait_for_timeout(700); return c, p, errors
    for width in (390, 1280):
        c, p, errors = page(width)
        for what, go, to in (("a link", "#app/plan", "plan"), ("Back", None, "today")):
            f = p.evaluate(WATCH, go); cover = [x for x in f if x[1] == "cover"]; leave = [x for x in f if x[1] == "leave"]; tag = f"{width} {what}"
            check(cover and leave and all(x[2] != to for x in cover), f"{tag}: the page changes only under the full stroke"); check(all(x[2] == to for x in leave[2:]), f"{tag}: the new page is there as the stroke leaves")
            check(leave and HALF - 20 <= leave[0][0] <= HALF + 200, f"{tag}: covered at {leave[:1]}"); check(f[-1][1] == "" and max(x[3] for x in f) <= 0, f"{tag}: the stroke is gone at the end, and nothing scrolls sideways")
            check(p.evaluate("document.activeElement.tagName") == "H1", f"{tag}: the focus moved to the new heading")
        # two addresses in quick succession: the last one is shown
        p.evaluate("location.hash = '#app/plan'; setTimeout(() => { location.hash = '#app/help'; }, 150)"); p.wait_for_timeout(1500); check(p.locator("main").get_attribute("data-route") == "help" and p.locator(".wipe[data-run]").count() == 0, f"{width}: the last address asked for is the one shown")
        # Back returns to the same place
        p.evaluate("location.hash = '#app/progress'"); p.locator("main[data-route=progress] h1").wait_for(); p.wait_for_timeout(1200); p.evaluate("scrollTo({ top: 420, behavior: 'instant' })"); p.wait_for_timeout(100); y = p.evaluate("scrollY"); p.evaluate("location.hash = '#app/plan'"); p.wait_for_timeout(1400); check(p.evaluate("scrollY") == 0, f"{width}: a page reached by a link starts at the top")
        p.go_back(); p.wait_for_timeout(1700); check(y > 60 and abs(p.evaluate("scrollY") - y) <= 2, f"{width}: Back returns to {y}, now {p.evaluate('scrollY')}")
        # signing out
        p.locator(".nbar button").first.click(); p.locator("#menu").get_by_role("button", name="Sign out").click(); p.locator(".land").wait_for(); check(not p.evaluate("localStorage.getItem('ff.user')"), f"{width}: signing out leads to the start page"); check(not errors, f"{width}: {errors[:1]}"); c.close()
    # no stroke with reduced motion, or in a hidden tab
    for how in ("reduced", "hidden"):
        c, p, errors = page(reduced=how == "reduced")
        if how == "hidden": p.evaluate("Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' })")
        f = p.evaluate(WATCH, "#app/plan"); check(all(x[1] == "" for x in f) and f[4][2] == "plan", f"{how}: the page changes at once, with no stroke {f[:3]}"); check(not errors, f"{how}: {errors[:1]}"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
