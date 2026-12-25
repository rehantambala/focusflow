"""The signed-in frame in a real browser: the top bar, the phone's tab bar, the road, the day count, the menu and the mark, in both themes.
The API is answered from fixtures. Serve the built client first (see render_screens.py), then:
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/shell.py          # screenshots go to OUT
"""
import datetime as dt, json, pathlib, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, OUT, T, fixtures, iso, launch, user

ROUTES = ("today", "plan", "progress", "materials", "learn", "practice", "rooms", "settings", "help", "length", "notebook", "red-sheet", "methods", "session", "test")
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
OVER = "document.documentElement.scrollWidth - document.documentElement.clientWidth"
# controls of the frame that are clipped by the window, overlap another, or are under 44 px
FRAME = """() => { const bad = [], shown = [...document.querySelectorAll('.shell a, .shell button, .dchip')].filter(e => e.getBoundingClientRect().width), box = e => e.getBoundingClientRect(), n = e => e.className + ' ' + e.textContent.slice(0, 14);
  for (const e of shown) { const r = box(e); if (r.left < 0 || r.right > innerWidth + .5) bad.push('outside: ' + n(e)); if (!e.matches('.dchip') && (r.height < 44 || r.width < 44)) bad.push(`small ${r.width.toFixed()}x${r.height.toFixed()}: ` + n(e));
    if (e.scrollWidth > e.clientWidth + 1 && !e.matches('.ib,.dchip')) bad.push('text wider than its control: ' + n(e));
    for (const o of shown) if (o !== e) { const s = box(o); if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) bad.push('overlap: ' + n(e) + ' / ' + n(o)); } }
  return bad; }"""
AT = "() => { const a = document.activeElement; return (a.getAttribute('aria-label') || a.textContent).trim(); }"

with sync_playwright() as pw:
    b = launch(pw)
    def page(width, theme="off", who=None, route="today", **kw):
        c = b.new_context(viewport={"width": width, "height": 844 if width < 700 else 900}, timezone_id="Asia/Kolkata", reduced_motion="reduce", **kw); who = who or user()
        c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});localStorage.setItem('ff.evening','{theme}');}}")
        def api(route_, req):
            if req.url.split("?")[0].endswith("/api/me") and req.method == "GET": return route_.fulfill(json={"user": who})
            return fixtures(route_, req)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e))); p.goto(f"{BASE}#app/{route}"); p.locator("main .h1, main h1").first.wait_for(); p.evaluate("document.fonts.ready"); return c, p, errors

    # every screen, at a phone's and a laptop's width, in both themes
    for width in (390, 1280):
        for theme in ("off", "on"):
            c, p, errors = page(width, theme)
            for r in ROUTES:
                p.evaluate(f"location.hash = '#app/{r}'"); p.locator(f"main[data-route={r}]").wait_for(); p.wait_for_timeout(250); tag = f"{width} {'evening' if theme == 'on' else 'day'} {r}"
                check(p.evaluate(OVER) <= 0, f"{tag}: sideways scroll"); check(not p.evaluate(FRAME), f"{tag}: {p.evaluate(FRAME)[:3]}")
                tabs = p.locator(".dock .tabs" if width < 761 else "header .tabs"); here = tabs.locator("[aria-current=page]")
                check(here.count() == (1 if r in ("today", "plan", "progress", "materials") else 0), f"{tag}: the active tab")
                if r in ("today", "progress", "plan"): p.screenshot(path=f"{OUT}/shell-{width}-{'evening' if theme == 'on' else 'day'}-{r}.png")
            check(p.locator(".dock").is_visible() == (width < 761) and p.locator("header .tabs").is_visible() == (width > 760), f"{width}: which bar carries the tabs")
            check(not errors, f"{width} {theme}: {errors[:1]}"); c.close()

    # the widths between and beyond, in the languages with longer words
    for lang in ("English", "Hindi", "Telugu"):
        c, p, _ = page(320, who=user(lang=lang)); p.wait_for_timeout(300)
        for width in (320, 360, 390, 760, 761, 860, 900, 901, 1200, 1201, 1280, 1440):
            p.set_viewport_size({"width": width, "height": 844}); p.wait_for_timeout(60); bad = p.evaluate(FRAME)
            check(p.evaluate(OVER) <= 0 and not bad, f"{lang} {width}: {p.evaluate(OVER)} {bad[:3]}")
            if width in (320, 390, 761, 1201): p.screenshot(path=f"{OUT}/shell-{lang}-{width}.png", clip={"x": 0, "y": 0, "width": width, "height": 100} if width > 760 else None)
        c.close()

    # the road: 30 of 70 days travelled; hidden with the day count when either end is missing; the last two days in words
    for width, bar in ((390, ".dock"), (1280, "header")):
        c, p, _ = page(width); r = p.locator(f"{bar} .way"); ratio = r.evaluate("e => e.querySelector('i').getBoundingClientRect().width / e.getBoundingClientRect().width")
        check(abs(ratio - 30 / 70) < .003, f"{width}: the road shows {ratio:.3f}, not {30 / 70:.3f}")
        flag = r.evaluate("e => e.querySelector('b').getBoundingClientRect().left / e.getBoundingClientRect().width"); check(abs(flag - 30 / 70) < .005, f"{width}: the flag is at {flag:.3f}")
        check(p.locator(".dchip:visible").inner_text().split()[:2] == ["40", "DAYS"], f"{width}: day count {p.locator('.dchip').inner_text()!r}")
        check(sum(e.is_visible() for e in p.locator(".way").all()) == 1, f"{width}: one road is shown"); c.close()
    none = dict(user()); none.pop("planStart")
    c, p, _ = page(1280, who=none); check(p.locator(".way").count() == 0 and p.locator(".dchip").count() == 0, "no plan start: the road and the day count are hidden"); c.close()
    c, p, _ = page(1280, who=user(exam_in=-3)); check(p.locator(".way").count() == 0 and p.locator(".dchip").count() == 0, "exam over: the road and the day count are hidden"); c.close()
    for days, words in ((0, "exam today"), (1, "exam tomorrow")):
        c, p, _ = page(1280, who=user(exam_in=days)); check(p.locator(".dchip .dl").inner_text().lower() == words, f"{days} days: {p.locator('.dchip .dl').inner_text()!r}"); check(p.evaluate(OVER) <= 0, "the flag at the end of the road widens the page"); c.close()
        c, p, _ = page(390, who=user(exam_in=days)); check(not p.evaluate(FRAME) and p.evaluate(OVER) <= 0, f"390, {days} days: {p.evaluate(FRAME)[:2]}"); c.close()
    # a start date that arrives after sign-in
    c, p, _ = page(1280, who=user()); p.evaluate("const u = JSON.parse(localStorage['ff.user']); delete u.planStart; localStorage['ff.user'] = JSON.stringify(u)"); p.reload(); p.locator("header .way").wait_for(timeout=4000); check(True, "the start is asked for"); c.close()

    # keyboard: the order of the controls, a visible ring on each, and the menu
    for width, order in ((1280, ["Skip to content", "Focus Flow, Today", "Today", "Plan", "Progress", "Materials", "Switch to evening theme", "Menu"]), (390, ["Skip to content", "Focus Flow, Today", "Switch to evening theme", "Menu"])):
        c, p, _ = page(width); got = []
        for _i in order:
            p.keyboard.press("Tab"); got.append(p.evaluate(AT)); check(p.evaluate("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; })()"), f"{width}: no focus ring on {got[-1]}")
        check(got == order, f"{width}: tab order {got}")
        for how in ("Escape", "scrim", "Close"):
            p.locator("header .ib").focus(); p.keyboard.press("Enter"); d = p.locator("dialog.sheet"); d.wait_for(); p.wait_for_timeout(60)
            check(d.locator(".ops a").all_inner_texts() and [x.lower() for x in d.locator(".ops a").all_text_contents()] == ["learn", "practice", "red sheet", "notebook", "materials", "methods", "settings", "help"], f"{width}: menu entries")
            if how == "Escape": p.screenshot(path=f"{OUT}/shell-{width}-menu.png"); p.keyboard.press("Escape")
            elif how == "scrim": p.mouse.click(8, 300)
            else: d.get_by_role("button", name="Close").click()
            p.wait_for_timeout(120); check(not d.is_visible(), f"{width}: {how} leaves the menu open"); check(p.evaluate("document.activeElement.matches('header .ib')"), f"{width}: after {how} the focus is on {p.evaluate(AT)!r}")
        if width == 390:
            m = p.locator(".dock button.tab"); m.click(); p.keyboard.press("Escape"); p.wait_for_timeout(120); check(p.evaluate("document.activeElement.matches('.dock button.tab')"), "the tab bar's Menu button gets the focus back")
            size = p.evaluate("Math.min(...[...document.querySelectorAll('.dock .tab')].map(e => parseFloat(getComputedStyle(e).fontSize)))"); check(size >= 12, f"tab labels are {size}px")
        p.locator("header .ib").click(); p.locator("dialog.sheet .ops a").first.click(); p.wait_for_timeout(400); check(p.evaluate("location.hash") == "#app/learn" and not p.locator("dialog.sheet").is_visible(), f"{width}: a menu link opens its page"); c.close()

    # the evening theme's hero belongs to signed-in screens: the landing page keeps its day colours
    looks = []
    for theme in ("off", "on"):
        c = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.evening','{theme}')"); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."})); c.route("https://accounts.google.com/**", lambda r: r.abort())
        p = c.new_page(); p.goto(BASE); p.locator(".land").wait_for(); looks.append(p.evaluate("[...document.querySelectorAll('.land, .land *')].map(e => { const s = getComputedStyle(e); return s.backgroundColor + s.color + s.backgroundImage; }).join('|')")); c.close()
    check(looks[0] == looks[1], "the landing page changes colour in the evening")

    # the mark at three sizes on the grounds it sits on
    root = pathlib.Path(__file__).parents[2]; svg = (root / "client/public/logo-mark.svg").read_text(); css = lambda n, f, d: svg.replace("<svg ", f'<svg width="{n}" height="{n}" ').replace('fill="#B21236"', f'fill="{f}"').replace('8v2.2h-.8z" fill="#FEB914"', f'8v2.2h-.8z" fill="{d}"')
    cells = "".join(f'<div style="background:{g};padding:20px;display:flex;gap:20px;align-items:center">{"".join(css(n, f, d) for n in (16, 32, 150))}</div>' for g, f, d in (("#FBFAF4", "#B21236", "#FEB914"), ("#7C1820", "#FBFAF4", "#7C1820"), ("#1B0B0E", "#FBFAF4", "#7C1820")))
    p = b.new_page(viewport={"width": 300, "height": 600}); p.set_content(f"<body style='margin:0'>{cells}"); p.screenshot(path=f"{OUT}/shell-mark.png"); b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
