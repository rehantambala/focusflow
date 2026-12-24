"""Checks the movement between pages in a real Chrome: swap, forward and back, the header and tab bar staying still, signing in and out,
reduced motion, a browser without View Transitions, and the scroll position on return.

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
AT = """t => { window.__vt.forEach(a => { a.currentTime = t; }); const cs = n => getComputedStyle(document.documentElement, n), vt = '::view-transition';
  const x = n => { const m = cs(n).transform; return !m || m === 'none' ? 0 : new DOMMatrix(m).m41; }, o = n => +cs(n).opacity;
  return { ox: x(vt + '-old(root)'), nx: x(vt + '-new(root)'), oo: o(vt + '-old(root)'), no: o(vt + '-new(root)'), top: cs(vt + '-group(ff-top)').transform, dock: cs(vt + '-group(ff-dock)').transform,
    behind: cs(vt).backgroundColor, ground: getComputedStyle(document.querySelector('.app,.land')).backgroundColor, over: document.documentElement.scrollWidth - innerWidth }; }"""
DIR = "document.documentElement.dataset.nav"
# Names of the animations that start in the page, kept from the first moment of the document.
WATCH = "window.__started = []; document.addEventListener('animationstart', e => { if (e.target.closest?.('.page,.land')) window.__started.push(e.animationName); }, true);"
ENTRANCES = {"ff-wipe", "ff-rise", "ff-day", "hero-grow"}
# Goes to a page and follows its title and content, frame by frame, for 1.2 s: any transform or clip, and any change of place once drawn.
FOLLOW = """async h => { window.__started = []; const at = new Map(), moved = new Set(); let frames = 0; const ready = document.querySelector('main').firstElementChild; location.hash = h;
  while (document.querySelector('main').firstElementChild === ready) await new Promise(r => requestAnimationFrame(r));
  for (const t0 = performance.now(); performance.now() - t0 < 1200; frames++) {
    for (const e of document.querySelectorAll('main .h1, main .hero-t, main .hero-t b, main .hb > *, main section > *, main aside > *, main .pg > *, main .stack > *, main .ops > *, main .kp li, main .wk-day')) { const s = getComputedStyle(e), r = e.getBoundingClientRect(), k = r.left + scrollX + ',' + (e.matches('.h1') ? r.top + scrollY : 0), n = e.tagName + '.' + e.className;
      if (e.matches('.note,.stamp')) continue; if (s.transform !== 'none' && !(e.matches('.hero-t') && s.transform === 'matrix(1, 0, 0, 1.3, 0, 0)')) moved.add(n + ' transform ' + s.transform); if (s.clipPath !== 'none' && e.matches('.h1')) moved.add(n + ' clip'); if (at.has(e) && at.get(e) !== k) moved.add(n + ' moved ' + at.get(e) + ' to ' + k); at.set(e, k); }
    await new Promise(r => requestAnimationFrame(r)); }
  return { frames, seen: at.size, title: [...at.keys()].some(e => e.matches('.h1,.hero-t')), moved: [...moved].slice(0, 4), started: [...new Set(window.__started)] }; }"""
FAST, BASE_MS = 180, 280  # --d-fast and --d-base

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
            c.add_init_script(WATCH); c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
            p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e))); p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and "socket.io" not in m.text and errs.append(m.text[:200]))
            return c, p, errs
        link = lambda p, name: (p.locator(".dock a" if mode == "phone" else "header.top nav a").filter(has_text=name).first)

        c, p, errs = page(); p.goto(BASE + "#app/today"); p.wait_for_timeout(900)
        check(p.evaluate("typeof document.startViewTransition") == "function", "this Chrome supports the View Transitions API")
        check(p.evaluate("history.scrollRestoration") == "manual", "the page restores scroll itself (history.scrollRestoration is manual)")

        def finish(p, wait=300): p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(wait)
        def movement(p, what, want, act):
            """Runs `act`, holds the movement and checks its direction, names, distances and opacities."""
            act(); found = p.evaluate(FIND) or []; sign = {"forward": -1, "back": 1, "swap": 0}[want]
            names = {"forward": ("ff-nav-out-l", "ff-nav-in-r"), "back": ("ff-nav-out-r", "ff-nav-in-l"), "swap": ("ff-nav-off", "ff-fade")}[want]
            check(p.evaluate(DIR) == want and f"::view-transition-old(root) {names[0]}" in found and f"::view-transition-new(root) {names[1]}" in found, f"{what}: the direction is '{want}' and it uses {names[0]} and {names[1]}")
            s0, mid, late, end = [p.evaluate(AT, t) for t in (0, 60, FAST, BASE_MS)]; p.evaluate(AT, 60); p.screenshot(path=f"{OUT}/{mode}-nav-{want}-mid.png")
            check(s0["oo"] == 1 and s0["ox"] == 0 and s0["no"] == 0 and s0["nx"] == -16 * sign, f"{what}, start: the old page is in place, the new one is clear and {s0['nx']:.0f}px away")
            check(0 < mid["oo"] < 1 and 0 < mid["no"] < 1 and (mid["ox"] * sign > 0 and mid["nx"] * -sign > 0 if sign else mid["ox"] == mid["nx"] == 0), f"{what}, middle: old {mid['ox']:.1f}px, new {mid['nx']:.1f}px, both part-way through the fade")
            check(late["oo"] == 0 and late["ox"] == 16 * sign and late["no"] < 1, f"{what}: the old page has gone at {FAST} ms ({late['ox']:.0f}px), before the new one is complete")
            check(end["no"] == 1 and end["nx"] == 0, f"{what}, end: the new page is in place at {BASE_MS} ms")
            check(max(x["over"] for x in (s0, mid, end)) <= 0 and mid["behind"] == mid["ground"], f"{what}: no sideways scrollbar, and the new ground is behind the fade ({mid['behind']})")
            return found, s0, mid
        def still_frame(what, found, s0, mid):
            part = "dock" if mode == "phone" else "top"
            check(s0["top"] == mid["top"] and s0[part] == mid[part] and s0[part] not in ("", "none") and not any("group(ff-" in f for f in found), f"{what}: the header{' and tab bar stay' if mode == 'phone' else ' stays'} still")

        # swap: Today -> Plan and back again; the order of the tabs does not matter
        m = movement(p, "Today to Plan", "swap", lambda: link(p, "Plan").click()); still_frame("Today to Plan", *m); finish(p)
        check(p.evaluate(DIR) is None and p.evaluate("document.documentElement.style.getPropertyValue('--nav-ground')") == "", "the direction and the ground are removed when the movement ends")
        check(p.evaluate("location.hash") == "#app/plan" and p.evaluate("document.activeElement && document.activeElement.id") == "main", "the address is #app/plan and focus moved to the main area")
        m = movement(p, "Plan to Today", "swap", lambda: link(p, "Today").click()); still_frame("Plan to Today", *m); finish(p)

        # forward into a length choice and a session; the browser's Back button comes out, and its Forward button goes in again
        m = movement(p, "Today to the length choice", "forward", lambda: p.get_by_role("link", name="Change length").first.click()); still_frame("Today to the length choice", *m); finish(p)
        m = movement(p, "The browser's Back button", "back", lambda: p.evaluate("history.back()")); still_frame("The browser's Back button", *m); finish(p)
        check(p.evaluate("location.hash") == "#app/today", "Back returned to Today")
        movement(p, "The browser's Forward button", "forward", lambda: p.evaluate("history.forward()")); finish(p)
        movement(p, "The length choice to a session", "forward", lambda: p.evaluate("location.hash = '#app/session?new=1&minutes=25&mode=both'")); finish(p)
        check(p.evaluate("document.activeElement && document.activeElement.id") == "main" or p.locator("main").evaluate("m => m.contains(document.activeElement)"), "focus is in the main area of the session")
        movement(p, "A session to Today", "back", lambda: p.evaluate("location.hash = '#app/today'")); finish(p)

        # a page opened from the menu: the closing sheet stays above the header
        p.get_by_role("button", name="Menu").first.click(); p.wait_for_timeout(400)
        seen = []  # Chromium keeps a closing sheet on the screen for its own movement; WebKit takes it away at once
        movement(p, "The menu to Settings", "swap", lambda: seen.append(p.evaluate("async () => { const d = document.querySelector('dialog.sheet'); [...d.querySelectorAll('a')].find(a => a.textContent === 'Settings').click(); await null; return getComputedStyle(d).display; }")))
        own = p.evaluate("document.getAnimations().some(a => (a.effect.pseudoElement || '').includes('(ff-sheet)'))")
        check(own if seen[0] != "none" else True, f"a menu sheet that is still closing has its own picture, so the header is not drawn over it (display {seen[0]}, own picture {own})"); finish(p, 500)
        p.evaluate("location.hash = '#app/today'"); p.evaluate(FIND); finish(p)

        # after a swap the title and the content stand still; bars still grow. Into and out of something, the page makes its own entrance.
        for name in ("plan", "progress", "materials", "learn", "practice", "rooms", "settings", "help", "today"):
            r = p.evaluate(FOLLOW, f"#app/{name}")
            check(r["title"] and r["seen"] > 2 and r["frames"] > 5 and not r["moved"] and not ENTRANCES & set(r["started"]), f"swap to {name}: the title and content have no transform and do not move ({r['seen']} parts, {r['frames']} frames) {r['moved']} {r['started']}")
            if name == "progress": check("pr-x" in r["started"], "swap to progress: the bars still grow")
        for what, h in (("forward to the length choice", "length"), ("back to Today", "today")):
            r = p.evaluate(FOLLOW, f"#app/{h}"); check("ff-rise" in r["started"] and {"ff-wipe", "hero-grow"} & set(r["started"]), f"{what}: the page's entrance is kept {r['started']}")

        # the whole movement takes well under a second, unpaused
        t = p.evaluate("""async () => { const t0 = performance.now(); location.hash = '#app/plan'; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise(r => { const f = () => document.documentElement.dataset.nav ? requestAnimationFrame(f) : r(); requestAnimationFrame(f); }); return performance.now() - t0; }""")
        check(t < 600, f"an unpaused movement finishes in {t:.0f} ms")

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
        check(found is not None and not any("ff-nav" in f or "(ff-" in f for f in found), f"with reduced motion only the whole screen fades: {found}")
        check(p.evaluate("window.__vt.every(a => a.effect.getTiming().duration === 180)"), "with reduced motion the fade lasts 180 ms")
        p.evaluate("window.__vt.forEach(a => a.finish())"); p.wait_for_timeout(300); c.close()

        # the first load keeps the entrance; then signing out and signing in: a swap each time, and the entrance is kept there too
        c, p, errs = page(); p.goto(BASE + "#app/today"); p.wait_for_timeout(1500)
        first = p.evaluate("window.__started"); check({"hero-grow", "ff-rise"} <= set(first), f"first load: the page's entrance is kept {sorted(set(first))}"); p.evaluate(FOLLOW, "#app/plan")
        p.get_by_role("button", name="Menu").first.click(); p.wait_for_timeout(400)
        movement(p, "Signing out", "swap", lambda: p.locator("dialog.sheet").get_by_role("button", name="Sign out").click()); finish(p, 400)
        check(p.locator(".land").count() == 1 and p.evaluate("location.hash") == "", "after signing out the start page shows and the address has no hash")
        p.locator("#em").fill("qa-nav@example.com"); p.locator("form.signin input[type=password]").fill("a long passphrase 1")
        p.evaluate("window.__started = []"); movement(p, "Signing in", "swap", lambda: p.locator("form.signin button[type=submit]").click()); finish(p, 1300)
        check("hero-grow" in p.evaluate("window.__started"), f"signing in: the page's entrance is kept {sorted(set(p.evaluate('window.__started')))}")
        check(p.locator(".land").count() == 0 or p.locator("form.signin").count() == 0, "after signing in the start page has gone")
        check(not errs, f"no console errors on signing out and in {errs[:2]}"); c.close()

        # a browser without View Transitions: the main area fades in, and nothing slides
        c, p, errs = page(); p.add_init_script("delete Document.prototype.startViewTransition"); p.goto(BASE + "#app/today"); p.wait_for_timeout(900)
        fade = p.evaluate("""async () => { location.hash = '#app/length'; for (let i = 0; i < 60; i++) { const a = document.querySelector('main').getAnimations()[0]; if (a) return [a.effect.getTiming().duration, a.effect.getKeyframes().map(k => [k.opacity, k.transform ?? null])]; await new Promise(r => requestAnimationFrame(r)); } return null; }""")
        check(fade == [BASE_MS, [["0", None], ["1", None]]] and p.evaluate(DIR) is None, f"without View Transitions the main area only fades in: {fade}")
        check(p.evaluate("document.activeElement.id") == "main" and not errs, "and focus still moves to the main area"); c.close()
        b.close()
    print("\n".join(notes)); print("\nAll movement checks passed." if not bad else f"\n{len(bad)} check(s) FAILED.")
    sys.exit(1 if bad else 0)
if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "desktop")
