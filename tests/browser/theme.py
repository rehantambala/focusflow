"""The day-and-night change in a real browser: both directions, from Settings, with motion reduced, by the clock, and in a hidden tab.
The API is answered from fixtures. Serve the built client first (see render_screens.py), then:
    tests/browser/.venv/bin/python tests/browser/theme.py            # ENGINE=chromium (default) or webkit
"""
import datetime as dt, json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, ENGINE, OUT, fixtures, launch, user

failures = []
def check(ok, what):
    if not ok: failures.append(what)
# where the page's main parts are, to show that a change of theme moves nothing
BOXES = "[...document.querySelectorAll('h1, h2, .nbar, .in, .sel, form, nav')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join('|')"
ANIMS = """document.getAnimations().filter(a => a.effect?.target?.closest?.('.sky')).map(a => ({ end: a.effect.getComputedTiming().endTime, times: a.effect.getComputedTiming().iterations,
  props: [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset','easing','composite','computedOffset'].includes(k)) }))"""
narrow = "document.documentElement.scrollWidth <= document.documentElement.clientWidth"

with sync_playwright() as pw:
    b = launch(pw)
    def page(width, place, reduced=False, pref="off", clock=None):
        c = b.new_context(viewport={"width": width, "height": 844 if width < 600 else 900}, timezone_id="Asia/Kolkata", reduced_motion="reduce" if reduced else "no-preference")
        start = f"if(!sessionStorage.getItem('set')){{sessionStorage.setItem('set','1');sessionStorage.setItem('ff-intro','1');localStorage.setItem('ff.evening','{pref}');"
        if place == "app": start += f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});"
        c.add_init_script(start + "}")
        c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())  # nothing leaves this machine
        p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
        if clock: p.clock.install(time=clock)
        p.goto(BASE + "#app/settings"); choice(p).wait_for()
        if not clock: p.wait_for_timeout(1500)  # let the page's own entrance finish
        return c, p, errors
    choice = lambda p: p.get_by_role("combobox", name="Evening colours")
    theme = lambda p: p.evaluate("document.documentElement.dataset.theme || 'day'")
    said = lambda p: p.evaluate("document.getElementById('ff-theme-status')?.textContent || ''")

    for width in (390, 1440):
        for place in ("app",):  # the landing page keeps its day colours
            tag = f"{ENGINE} {width} {place}"
            c, p, errors = page(width, place)
            check(p.locator(".sky").count() == 0 and said(p) == "", f"{tag}: something ran on first load")
            toggle = choice(p); toggle.focus(); p.wait_for_timeout(900); before = p.evaluate(BOXES)
            for key, kind, name, words in (("on", "sky-dusk", "evening", "Evening theme on"), ("off", "sky-dawn", "day", "Daytime theme on")):
                toggle.focus(); toggle.click(); p.get_by_role("option", name={"on": "Always on", "off": "Off"}[key], exact=True).click(); p.locator(f".sky.{kind}").wait_for(state="attached", timeout=2000)
                check(p.locator(".sky-star").count() == 40 and p.locator(".sky-cloud").count() == 3 and p.locator(".sky").get_attribute("aria-hidden") == "true", f"{tag} {name}: stars or aria-hidden")
                anims = p.evaluate(ANIMS)
                check(anims and all(a["end"] <= 1800 and a["times"] == 1 for a in anims), f"{tag} {name}: an animation runs long or repeats")
                extra = {x for a in anims for x in a["props"]} - {"transform", "opacity", "clipPath"}
                check(not extra, f"{tag} {name}: animates {extra}")
                check(p.evaluate(narrow), f"{tag} {name}: sideways scroll during the change")
                p.wait_for_timeout(350); p.screenshot(path=f"{OUT}/theme-{ENGINE}-{width}-{place}-{name}-mid.png")
                p.wait_for_timeout(1800)
                check(p.locator(".sky").count() == 0, f"{tag} {name}: the sky stayed")
                check(theme(p) == name and said(p) == words and toggle.get_attribute("data-value") == key, f"{tag} {name}: {theme(p)}, {said(p)!r}")
                check(p.evaluate("document.getElementById(document.activeElement.getAttribute('aria-labelledby'))?.textContent === 'Evening colours'"), f"{tag} {name}: focus left the control")
                check(p.evaluate(narrow), f"{tag} {name}: sideways scroll")
                after = p.evaluate(BOXES)
                check(after == before, f"{tag} {name}: something moved")
                p.screenshot(path=f"{OUT}/theme-{ENGINE}-{width}-{place}-{name}.png")
            check(not errors, f"{tag}: {errors[:1]}"); c.close()

            c, p, errors = page(width, place, reduced=True)
            choice(p).click(); p.get_by_role("option", name="Always on").click(); p.wait_for_timeout(40)
            fade = p.evaluate("document.body.getAnimations().map(a => a.effect.getComputedTiming().duration)")
            check(theme(p) == "evening" and p.locator(".sky").count() == 0 and said(p) == "Evening theme on" and all(d == 150 for d in fade), f"{tag} reduced: {theme(p)} {fade}")
            c.close()

    ist = dt.timezone(dt.timedelta(hours=5, minutes=30)); today = dt.date.today()
    for hour, name, kind in ((20, "evening", "sky-dusk"), (4, "day", "sky-dawn")):
        for hidden in (False, True):
            tag = f"{ENGINE} clock {hour}:59 hidden={hidden}"
            c, p, errors = page(390, "app", pref="auto", clock=dt.datetime(today.year, today.month, today.day, hour, 59, 40, tzinfo=ist))
            if hidden: p.evaluate("Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' })")
            p.clock.fast_forward(35000); p.wait_for_timeout(100)
            check(theme(p) == name, f"{tag}: {theme(p)}")
            if hidden: check(p.locator(".sky").count() == 0, f"{tag}: a sky ran in a hidden tab")
            else:
                check(p.locator(f".sky.{kind}.sky-gentle").count() == 1, f"{tag}: no gentle sky")
                check(all(a["end"] <= 1800 for a in p.evaluate(ANIMS)), f"{tag}: too long")
            check(not errors, f"{tag}: {errors[:1]}"); c.close()
    b.close()
print(f"{ENGINE}: {'all checks passed' if not failures else str(len(failures)) + ' failures'}")
for f in failures[:10]: print(" ", f[:200])
sys.exit(1 if failures else 0)
