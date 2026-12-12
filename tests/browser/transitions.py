"""Checks the movement between pages in a real Chrome: forward and back, with reduced motion, and the scroll position on return.

The animations are paused part-way and measured, and screenshots are taken of those frames, so the direction is checked from what
the browser draws, not from the code that asks for it. Uses the same fixtures as render_screens.py.

    cd client && npm run build && cd dist && python3 -m http.server 4173 --bind 127.0.0.1 &
    python3 tests/browser/transitions.py [desktop|phone]

Settings (environment): BASE, CHROME, ENGINE (chromium, firefox or webkit) and OUT, as in render_screens.py.
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, ENGINE, OUT, fixtures, launch, user

FIND = """async () => {
  for (let i = 0; i < 240; i++) {
    const an = document.getAnimations().filter(a => (a.effect?.pseudoElement || '').startsWith('::view-transition'));
    if (an.length) { window.__vt = an; an.forEach(a => a.pause()); return an.map(a => a.effect.pseudoElement + ' ' + (a.animationName || '')); }
    await new Promise(r => requestAnimationFrame(r));
  }
  return null;
}"""
AT = """t => { window.__vt.forEach(a => { a.currentTime = t; }); const cs = n => getComputedStyle(document.documentElement, n);
  const x = n => { const m = cs(n).transform; if (!m || m === 'none') return 0; return new DOMMatrix(m).m41; };
  return { old: x('::view-transition-old(root)'), nw: x('::view-transition-new(root)'), oldFilter: cs('::view-transition-old(root)').filter, newFilter: cs('::view-transition-new(root)').filter, over: document.documentElement.scrollWidth - innerWidth }; }"""

def main(mode):
    W, H = (390, 844) if mode == "phone" else (1440, 900)
    bad, notes = [], []
    def check(ok, what):
        notes.append(("PASS " if ok else "FAIL ") + what)
        if not ok: bad.append(what)
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        b = launch(pw)
        def page(reduced=False):
            c = b.new_context(viewport={"width": W, "height": H}, is_mobile=(mode == "phone" and ENGINE != "firefox"), has_touch=(mode == "phone"), timezone_id="Asia/Kolkata", reduced_motion="reduce" if reduced else "no-preference")
            c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','off');}}")
            c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort())
            p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e))); p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and "socket.io" not in m.text and errs.append(m.text[:200]))
            return c, p, errs
        link = lambda p, name: (p.locator(".dock a" if mode == "phone" else "header.top nav a").filter(has_text=name).first)

        c, p, errs = page(); p.goto(BASE + "#app/today"); p.wait_for_timeout(900)
        check(p.evaluate("typeof document.startViewTransition") == "function", "this Chrome supports the View Transitions API")
        check(p.evaluate("history.scrollRestoration") == "manual", "the page restores scroll itself (history.scrollRestoration is manual)")

        # forward: Today -> Plan
        link(p, "Plan").click(); found = p.evaluate(FIND)
        check(found is not None and any("view-transition-new(root) ff-fwd-in" in f for f in found or []) and any("view-transition-old(root) ff-fwd-out" in f for f in found or []), f"forward uses the forward animations: {found}")
        check(p.evaluate("document.documentElement.dataset.nav") == "forward", "the direction is 'forward' while it runs")
        f0 = p.evaluate(AT, 0); fm = p.evaluate(AT, 240); p.screenshot(path=f"{OUT}/{mode}-nav-forward-mid.png"); fe = p.evaluate(AT, 600)
        check(abs(f0["nw"] - W) < 2 and f0["old"] == 0, f"forward, start: new page is one screen to the right ({f0['nw']:.0f}px), old page in place")
        check(0 < fm["nw"] < W and fm["old"] < 0, f"forward, middle: new page is arriving from the right ({fm['nw']:.0f}px) while the old drifts left ({fm['old']:.0f}px)")
        check(abs(fe["nw"]) < 1 and fe["old"] < 0 and "brightness" in fe["oldFilter"], f"forward, end: new page in place, old page dimmed ({fe['old']:.0f}px, {fe['oldFilter']})")
        check(max(f0["over"], fm["over"], fe["over"]) <= 0, "no sideways scrollbar appears during the movement")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300)
        check(p.evaluate("document.documentElement.dataset.nav") is None, "the direction is removed when the movement ends")
        check(p.evaluate("location.hash") == "#app/plan" and p.evaluate("document.activeElement && document.activeElement.id") == "main", "the address is #app/plan and focus moved to the main area")

        # back: Plan -> Today (a tab to the left)
        link(p, "Today").click(); found = p.evaluate(FIND)
        check(found is not None and any("view-transition-old(root) ff-back-out" in f for f in found or []) and any("view-transition-new(root) ff-back-in" in f for f in found or []), f"back uses the back animations: {found}")
        check(p.evaluate("document.documentElement.dataset.nav") == "back", "the direction is 'back' while it runs")
        b0 = p.evaluate(AT, 0); bm = p.evaluate(AT, 240); p.screenshot(path=f"{OUT}/{mode}-nav-back-mid.png"); be = p.evaluate(AT, 540)
        check(b0["old"] == 0 and b0["nw"] < 0, f"back, start: the page being left is in place, the earlier page is behind it and shifted left ({b0['nw']:.0f}px)")
        check(bm["old"] > 0 and bm["nw"] < 0, f"back, middle: the page being left is sliding away to the right ({bm['old']:.0f}px)")
        check(abs(be["old"] - W) < 2 and abs(be["nw"]) < 1, f"back, end: the page being left is one screen to the right, the earlier page is in place")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300)

        # the browser's Back button after a forward step is a back movement; going forward again is forward
        link(p, "Progress").click(); p.evaluate(FIND); p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300)
        p.go_back(); found = p.evaluate(FIND); check(p.evaluate("document.documentElement.dataset.nav") == "back", "the browser's Back button after going to a tab on the right moves back")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300); check(p.evaluate("location.hash") == "#app/today", "Back returned to Today")
        p.go_forward(); p.evaluate(FIND); check(p.evaluate("document.documentElement.dataset.nav") == "forward", "the browser's Forward button moves forward")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300)

        # the whole movement takes well under a second, unpaused
        t = p.evaluate("""async () => { const t0 = performance.now(); location.hash = '#app/plan'; await new Promise(r => { const f = () => document.documentElement.dataset.nav ? requestAnimationFrame(f) : r(); requestAnimationFrame(f); }); return performance.now() - t0; }""")
        check(t < 900, f"an unpaused forward movement finishes in {t:.0f} ms")

        # scroll position: scroll down the Plan, leave, and come back with Back
        p.wait_for_timeout(500); p.evaluate("window.scrollTo({ top: 400, behavior: 'instant' })"); p.wait_for_timeout(100); y0 = p.evaluate("scrollY")
        if y0 > 60:
            link(p, "Progress").evaluate("e => e.click()"); p.evaluate(FIND); p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(400)  # a script click, so the browser does not scroll the link into view first
            check(p.evaluate("scrollY") == 0, "a page reached by a link starts at the top")
            p.go_back(); p.evaluate(FIND); p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(900)
            check(abs(p.evaluate("scrollY") - y0) <= 2, f"Back returns the Plan to where it was scrolled ({y0}px; now {p.evaluate('scrollY')}px)")
        else: notes.append(f"SKIP scroll test: the Plan screen is only {y0}px scrollable here")
        check(not errs, f"no console errors or page errors {errs[:2]}"); c.close()

        # reduced motion: only a short fade, no sliding
        c, p, errs = page(reduced=True); p.goto(BASE + "#app/today"); p.wait_for_timeout(900); link(p, "Plan").click(); found = p.evaluate(FIND)
        check(p.evaluate("document.documentElement.dataset.nav") == "still", "with reduced motion the direction is 'still'")
        check(found is not None and not any("ff-fwd" in f or "ff-back" in f for f in found), f"with reduced motion no sliding animation runs: {found}")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300); c.close()

        # signing out moves back
        c, p, errs = page(); p.goto(BASE + "#app/today"); p.wait_for_timeout(900)
        p.get_by_role("button", name="Menu").first.click(); p.wait_for_timeout(300); p.locator("dialog.sheet").get_by_role("button", name="Sign out").click(); found = p.evaluate(FIND)
        check(p.evaluate("document.documentElement.dataset.nav") == "back", "signing out moves back")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(400); check(p.locator(".land").count() == 1 and p.evaluate("location.hash") == "", "after signing out the start page shows and the address has no hash")
        check(not errs, f"no console errors on sign-out {errs[:2]}"); c.close()
        b.close()
    print("\n".join(notes)); print("\nAll movement checks passed." if not bad else f"\n{len(bad)} check(s) FAILED.")
    sys.exit(1 if bad else 0)
if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "desktop")
