"""The public pages and the landing page, signed in and not: no dead link, a working Back, a title for each page, nothing wider than the window, no finding by axe, and a clean print.
Each page is looked at 1440, 1180 and 390 px wide in both themes. The pictures go to OUT.

    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/public.py          # or one part: off, on, moves
"""
import json, os, pathlib, re, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, fixtures, user

ROOT = pathlib.Path(__file__).parents[2]; OUT = os.getenv("OUT", "tests/browser/shots/public"); os.makedirs(OUT, exist_ok=True)
AXE = (ROOT / "client/node_modules/axe-core/axe.min.js").read_text()
NAMES = json.loads(re.search(r"const NAMES = (\[.*?\])", (ROOT / "client/src/lib/pages.js").read_text())[1])
PARTS = sys.argv[1:] or ["off", "on", "moves"]; bad = []
def check(ok, what, note=""):
    if not ok: bad.append(what)
    if not ok or os.getenv("SHOW"): print(("PASS " if ok else "FAIL ") + what + (f"  {note}" if not ok else ""))
def page(b, width=1180, theme="off", who=None, motion="reduce", lang=None):
    c = b.new_context(viewport={"width": width, "height": 900 if width > 500 else 844}, reduced_motion=motion); who = who or (lang and user(lang=lang))
    c.add_init_script("if (location.protocol !== 'about:') { sessionStorage.setItem('ff-intro','1');" + f"localStorage.setItem('ff.evening','{theme}');" + (f"if (!localStorage.getItem('ff.user')) localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});" if who else "") + "}")
    c.route("**/api/**", fixtures if who else lambda r: fixtures(r, r.request) if r.request.url.endswith("/auth/exams") else r.fulfill(status=401, json={"error": "Sign in to continue."})); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
    p = c.new_page(); p.set_default_timeout(10000); p.errors = []; p.on("pageerror", lambda e: p.errors.append(str(e))); return p
def go(p, address): p.goto("about:blank"); p.goto(BASE + address); p.wait_for_selector("h1"); p.wait_for_timeout(150)
WIDE = "document.documentElement.scrollWidth - innerWidth"
SMALL = """() => [...document.querySelectorAll('nav a, .nbar a, .nbar button, .foot a, .trust a, .prob a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).map(e => e.textContent).slice(0, 4)"""

def looks(b, theme):
    links = set()
    for width in (1440, 1180, 390):
        p = page(b, width, theme)
        for name in ["", *NAMES]:
            at = f"{name or 'landing'} {width} {theme}"; go(p, name and "#" + name); over = p.evaluate(WIDE); check(over <= 0, f"{at}: nothing wider than the window", f"{over} px")
            found = p.evaluate("async src => { (0, eval)(src); return (await axe.run(document)).violations.map(v => v.id + ' ' + v.nodes[0].target.join(' ')); }", AXE); check(not found, f"{at}: axe finds nothing", found)
            check(not p.evaluate(SMALL), f"{at}: links are 44 px high", p.evaluate(SMALL)); links |= set(p.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))"))
            p.screenshot(path=f"{OUT}/{name or 'landing'}-{width}-{'evening' if theme == 'on' else 'day'}.png", full_page=True)
        check(not p.errors, f"{width} {theme}: no script error", p.errors); p.context.close()
    return links
def alive(b, links):
    p = page(b)
    for to in sorted(links):
        if to.startswith("mailto:"): check("@" in to, f"{to}: an address"); continue
        if to.startswith("/"): r = p.request.get(BASE.rstrip("/") + to); check(r.ok and "html" not in r.headers.get("content-type", ""), f"{to}: is served", r.status); continue
        if not to.startswith("#") or to.startswith("#app"): check(to.startswith("#app"), f"{to}: an address this check knows"); continue
        go(p, to); name, _, part = to[1:].partition("/")
        if name == "main": continue   # the link that skips the bar, on the page itself
        if name in NAMES: seen = p.locator(".pub h1").count() == 1 and (not part or p.evaluate("id => { const r = document.getElementById(id)?.getBoundingClientRect(); return !!r && r.top >= 0 && r.top < innerHeight; }", to[1:]))
        else: seen = p.locator(".land").count() == 1 and (not name or p.evaluate("id => !!document.getElementById(id)", name))
        check(seen, f"{to}: leads to its page and part")
def moves(b):
    links = set()
    for who in (None, user()):
        p = page(b, who=who); kind = "signed in" if who else "signed out"
        for name in NAMES: go(p, "#" + name); check(p.title().endswith(" · FocusFlow") and p.locator("h1").inner_text().strip() != "", f"{name}, {kind}: opens by its address, with a title", p.title()); links |= set(p.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))"))
        check(len({(go(p, "#" + n), p.title())[1] for n in NAMES}) == len(NAMES), f"{kind}: each title is its own")
        # Back: from a page opened in the app or on the landing page, to the place that was left.
        start = "#app/settings" if who else ""; go(p, start); p.wait_for_timeout(500); link = p.locator("a[href='#privacy']:not([target])").first; link.scroll_into_view_if_needed(); p.wait_for_timeout(200); y = p.evaluate("scrollY"); link.click(); p.wait_for_selector(".pub h1"); p.wait_for_timeout(200)
        check(p.evaluate("scrollY") == 0, f"{kind}: a page opens at its top", p.evaluate("scrollY")); p.locator(".pub-l a").nth(3).click(); p.wait_for_timeout(300); check(p.evaluate("scrollY") > 0, f"{kind}: the contents lead to a part")
        p.go_back(); p.wait_for_timeout(300); check(p.evaluate("scrollY") == 0 and p.locator(".pub").count() == 1, f"{kind}: Back returns to the top of the page", p.evaluate("scrollY")); p.go_back(); p.wait_for_selector(".pub", state="detached"); p.wait_for_timeout(900)
        check(abs(p.evaluate("scrollY") - y) < 4, f"{kind}: Back returns to the place that was left", f"{y} then {p.evaluate('scrollY')}"); p.go_forward(); p.wait_for_selector(".pub h1"); check(True, "")
        p.locator(".nbar a").first.click(); p.wait_for_selector(".pub", state="detached"); check(p.locator("#main h1" if who else ".land").count() == 1, f"{kind}: the bar leads home"); check(not p.errors, f"{kind}: no script error", p.errors); p.context.close()
    p = page(b); go(p, "#privacy"); p.locator(".nbar-r a").click(); p.wait_for_selector(".land"); p.wait_for_timeout(300); check(p.evaluate("document.activeElement.id") == "em", "Sign in on a public page puts the focus in the form"); p.context.close()
    p = page(b, motion="no-preference"); go(p, ""); p.wait_for_timeout(300); p.locator(".foot a[href='#privacy']").scroll_into_view_if_needed(); p.locator(".foot a[href='#privacy']").click(); p.wait_for_selector(".pub h1"); p.wait_for_timeout(1300); check(p.evaluate("scrollY") == 0 and p.locator(".land").count() == 0 and not p.errors, "with motion, the page changes under the stroke", p.errors); p.context.close()
    # Each part of the problem leads to the part of the page that shows the answer.
    for motion in ("reduce", "no-preference"):
        for width in (1440, 390):
            p = page(b, width, motion=motion); go(p, ""); p.wait_for_timeout(300); hrefs = p.evaluate("[...document.querySelectorAll('.prob a')].map(a => a.getAttribute('href'))"); check(len(hrefs) == 3, "three parts, each with a link")
            for to in hrefs:
                p.locator(f".prob a[href='{to}']").scroll_into_view_if_needed(); p.wait_for_timeout(150); p.locator(f".prob a[href='{to}']").click(); p.wait_for_timeout(200); p.wait_for_function("() => { const y = scrollY, still = y === window.lastY; window.lastY = y; return still; }", polling=200)   # until the page has come to rest
                top = p.evaluate("id => document.getElementById(id).getBoundingClientRect().top", to[1:]); check(-2 <= top < p.viewport_size["height"] * .6, f"landing {width} {motion}: {to} comes into view", top)
            p.context.close()
    for lang in ("Hindi", "Telugu"):
        for width in (1440, 390):
            p = page(b, width, lang=lang)
            for name in NAMES: go(p, "#" + name); over = p.evaluate(WIDE); check(over <= 0 and p.locator("h1").inner_text().isascii() is False, f"{name} in {lang} at {width}: translated, and fits", f"{over} px")
            p.context.close()
    p = page(b, theme="on")
    for name in NAMES:
        go(p, "#" + name); p.emulate_media(media="print"); got = p.evaluate("""() => { const shown = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }, t = document.querySelector('.pub-t'), rgb = c => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
          return { extra: ['.nbar', '.foot', '.pub-l nav', '.skip'].filter(shown), dark: Math.max(...rgb(getComputedStyle(t).color)) < 90, page: rgb(getComputedStyle(t).backgroundColor).every(v => v > 240) }; }""")
        check(got == {"extra": [], "dark": True, "page": True}, f"{name}: prints as dark text on white, without the bars, in the evening too", got)
        if name == "privacy": p.pdf(path=f"{OUT}/privacy-print.pdf", format="A4", margin={k: "16mm" for k in ("top", "bottom", "left", "right")})
        p.emulate_media(media="screen")
    return links
with sync_playwright() as pw:
    b = pw.chromium.launch(); links = set()
    for part in PARTS: links |= moves(b) if part == "moves" else looks(b, part)
    alive(b, links); b.close()
print(f"{', '.join(PARTS)}: {len(bad)} failed" if bad else f"{', '.join(PARTS)}: all checks passed, {len(links)} links followed")
sys.exit(1 if bad else 0)
