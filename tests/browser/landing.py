"""The landing page with no API behind it: the opening plays once in a session, reduced motion never asks for the motion file and shows everything, the stroke
covers the first screen and the days run out, the example question works by keyboard, the exam date gives a real number, and nothing scrolls sideways.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/landing.py"""
import datetime as dt, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, launch
bad = []
def check(name, ok, note=""):
    print(("PASS " if ok else "FAIL ") + name + (f"  {note}" if note and not ok else ""))
    if not ok: bad.append(name)
def page(b, width=1280, height=800, motion="no-preference"):
    c = b.new_context(viewport={"width": width, "height": height}, reduced_motion=motion); asked, errors = [], []
    c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."})); c.route("https://accounts.google.com/**", lambda r: r.abort())
    p = c.new_page(); p.on("request", lambda r: asked.append(r.url)); p.on("pageerror", lambda e: errors.append(str(e))); p.goto(BASE); p.wait_for_selector("h1"); return p, asked, errors
with sync_playwright() as pw:
    b = launch(pw)
    p, asked, errors = page(b); root = p.locator(".lp")
    check("the opening plays", root.get_attribute("data-intro") in ("cover", "leave")); p.wait_for_timeout(2300); check("and is taken away", root.get_attribute("data-intro") is None)
    p.reload(); p.wait_for_selector("h1"); check("it plays once in a session", root.get_attribute("data-intro") is None)
    to = lambda share: (p.evaluate("s => { const r = document.querySelector('.run'); scrollTo(0, s * (r.offsetHeight - innerHeight)); }", share), p.wait_for_timeout(1300))
    seen = lambda s: p.evaluate("s => getComputedStyle(document.querySelector(s)).visibility", s)
    to(.4); check("the stroke covers the first screen", seen(".hero") == "hidden" and p.locator(".trav .big-n").inner_text() == "120")
    to(.78); check("the days run out", p.locator(".trav .big-n").inner_text() == "0" and p.locator(".trav").get_attribute("data-n") == "none")
    to(1); check("the stroke leaves", seen(".trav") == "hidden" and seen(".under") == "visible"); to(0); check("and comes back with the scroll", seen(".hero") == "visible")
    p.locator(".nbar-r .out").click(); check("Sign in puts the focus in the form", p.evaluate("document.activeElement.id") == "em" and "Welcome back" in p.locator("#mode").text_content()); check("no script error", not errors, errors)
    p, asked, errors = page(b, motion="reduce"); p.wait_for_timeout(500)
    check("reduced motion never asks for the motion file", not any("landing-motion" in u for u in asked)); check("and all ten steps stand still", p.locator(".stp li").count() == 10 and p.locator(".lp[data-live]").count() == 0)
    p.locator(".hero .tk").click(); key = p.keyboard; check("the question opens on its first choice", p.evaluate("document.activeElement.getAttribute('role')") == "radio")
    key.press("ArrowDown"); key.press("Space"); check("a choice alone gives nothing away", p.locator(".op.right").count() == 0); key.press("Tab"); key.press("ArrowDown"); key.press("Enter"); p.wait_for_timeout(100)
    check("the verdict has the focus", p.evaluate("document.activeElement.textContent") == "Correct." and p.locator(".op.right").count() == 1); key.press("Escape")
    start = dt.datetime.strptime(p.locator("#dd").input_value(), "%d/%m/%Y"); p.locator("#dd").fill(""); p.locator("#dd").type((start - dt.timedelta(days=115)).strftime("%d/%m/%Y")); p.wait_for_timeout(100)  # it opens at 120 days
    check("the exam date gives the real number of days", p.locator(".when .big-n").inner_text() == "5", p.locator(".when .big-n").inner_text())
    for width in (320, 390, 820, 1280):
        for motion in ("reduce", "no-preference"):
            p, _, errors = page(b, width, motion=motion); p.wait_for_timeout(400); over = p.evaluate("document.documentElement.scrollWidth - innerWidth"); check(f"nothing scrolls sideways at {width} px, {motion}", over <= 0 and not errors, f"{over} px {errors}")
    b.close()
sys.exit(1 if bad else 0)
