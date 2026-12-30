"""The signed-in frame in a real browser: the bar, the menu that fills the page, and an unknown address, in both themes.
The API is answered from fixtures. Serve the built client first (see render_screens.py), then:
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/shell.py          # screenshots go to OUT
"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, OUT, fixtures, launch, user

ROUTES = ("today", "plan", "progress", "materials", "learn", "ask", "practice", "rooms", "settings", "help", "length", "notebook", "red-sheet", "methods", "session", "test", "nowhere")
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
OVER = "document.documentElement.scrollWidth - document.documentElement.clientWidth"
# controls of the frame that are clipped by the window, overlap another, or are under 44 px
FRAME = """() => { const bad = [], shown = [...document.querySelectorAll('.shell a, .shell button')].filter(e => e.getBoundingClientRect().width), box = e => e.getBoundingClientRect(), n = e => e.className + ' ' + e.textContent.slice(0, 14);
  for (const e of shown) { const r = box(e); if (r.left < 0 || r.right > innerWidth + .5) bad.push('outside: ' + n(e)); if (r.height < 44 || r.width < 44) bad.push(`small ${r.width.toFixed()}x${r.height.toFixed()}: ` + n(e));
    if (e.scrollWidth > e.clientWidth + 1) bad.push('text wider than its control: ' + n(e));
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
        p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e))); p.goto(f"{BASE}#app/{route}"); p.locator("main h1").first.wait_for(); p.evaluate("document.fonts.ready"); return c, p, errors

    # every screen, at a phone's and a laptop's width, in both themes
    for width in (390, 1280):
        for theme in ("off", "on"):
            c, p, errors = page(width, theme)
            for r in ROUTES:
                p.evaluate(f"location.hash = '#app/{r}'"); p.locator(f"main[data-route={r}]").wait_for(); p.wait_for_timeout(200); tag = f"{width} {'evening' if theme == 'on' else 'day'} {r}"
                check(p.evaluate(OVER) <= 0, f"{tag}: sideways scroll"); check(not p.evaluate(FRAME), f"{tag}: {p.evaluate(FRAME)[:3]}"); check(p.locator("h1").count() == 1 and p.title().endswith("FocusFlow"), f"{tag}: one title")
                check(p.locator("#book[aria-current=page]").count() == (1 if r == "notebook" else 0), f"{tag}: the book is marked as open only on its page")
            check(not errors, f"{width} {theme}: {errors[:1]}"); c.close()

    # the widths between and beyond, in the languages with longer words
    for lang in ("English", "Hindi", "Telugu"):
        c, p, _ = page(320, who=user(lang=lang)); p.wait_for_timeout(300)
        for width in (320, 360, 390, 760, 820, 821, 900, 1200, 1280, 1440):
            p.set_viewport_size({"width": width, "height": 844}); p.wait_for_timeout(60); bad = p.evaluate(FRAME)
            check(p.evaluate(OVER) <= 0 and not bad, f"{lang} {width}: {p.evaluate(OVER)} {bad[:3]}")
        p.locator(".nbar button").first.click(); p.locator("#menu").wait_for()
        for width in (320, 390, 820, 1280): p.set_viewport_size({"width": width, "height": 700}); p.wait_for_timeout(60); check(p.evaluate(OVER) <= 0, f"{lang} {width}: the menu scrolls sideways")
        c.close()

    # keyboard: the order of the controls, a visible ring on each, and the menu
    for width in (1280, 390):
        c, p, _ = page(width, route="plan"); got = []
        for _i in range(4 if width == 390 else 5):
            p.keyboard.press("Tab"); got.append(p.evaluate("document.activeElement.className + ' ' + document.activeElement.textContent.trim()")); check(p.evaluate("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; })()"), f"{width}: no focus ring on {got[-1]}")
        check([g.split()[0] for g in got[:4]] == ["skip", "tk", "brand", "tk"] and "Menu" in got[1] and "Book" in got[3], f"{width}: tab order {got}")
        menu = p.locator(".nbar button").first; menu.focus(); p.keyboard.press("Enter"); p.locator("#menu").wait_for()
        check(menu.get_attribute("aria-expanded") == "true" and menu.inner_text().lower() == "close" and p.locator("main").get_attribute("inert") is not None, f"{width}: the open menu says so, and the page behind it is out of reach")
        check([x.strip() for x in p.locator("#menu .cap").all_text_contents()] == ["Today", "Mistake book", "Plan", "Materials", "Progress"], f"{width}: the main pages"); check(p.locator("#menu [aria-current=page]").text_content().startswith("Plan"), f"{width}: the open page is marked")
        check(p.locator("#menu .menu-m").inner_text().split("\n")[-1].strip() == "Sign out", f"{width}: signing out is last"); p.screenshot(path=f"{OUT}/shell-{width}-menu.png")
        p.keyboard.press("Escape"); p.wait_for_timeout(120); check(p.locator("#menu").count() == 0 and p.evaluate("document.activeElement.textContent.trim()") == "Menu", f"{width}: Escape closes the menu and the focus returns")
        menu.click(); p.locator("#menu a").filter(has_text="Progress").click(); p.locator("main[data-route=progress]").wait_for(); check(p.locator("#menu").count() == 0 and p.evaluate("document.activeElement.tagName") == "H1", f"{width}: a menu link opens its page, closes the menu and moves the focus"); c.close()

    # the evening theme's hero belongs to signed-in screens: the landing page keeps its day colours
    looks = []
    for theme in ("off", "on"):
        c = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.evening','{theme}')"); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."})); c.route("https://accounts.google.com/**", lambda r: r.abort())
        p = c.new_page(); p.goto(BASE); p.locator(".land").wait_for(); looks.append(p.evaluate("[...document.querySelectorAll('.land, .land *')].map(e => { const s = getComputedStyle(e); return s.backgroundColor + s.color + s.backgroundImage; }).join('|')")); c.close()
    check(looks[0] == looks[1], "the landing page changes colour in the evening")

    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
