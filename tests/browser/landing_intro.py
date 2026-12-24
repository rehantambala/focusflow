"""The landing page's opening sequence, hero and strip, with the API answered by a stand-in: the opening plays once in a session, Skip and Escape
end it, reduced motion never sees it, and a late motion file means it is left out. Then what the page must keep: one h1, the main button on the
first screen, plain links, a still strip, the tilt only over the ticket, and no sideways scroll at 320, 360 and 1280 px in three languages.
A signed-out visitor is always shown English, so Hindi and Telugu are put in by changing the built script on its way to the browser.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/landing_intro.py
PART=played, ended, kept or widths runs one part, so that they can run side by side. Screenshots go to OUT."""
import os, pathlib, re, sys, tempfile, time
from playwright.sync_api import sync_playwright

BASE = os.getenv("BASE", "http://localhost:4173/")
OUT = pathlib.Path(os.getenv("OUT", tempfile.mkdtemp(prefix="landing-"))); OUT.mkdir(parents=True, exist_ok=True)
SEEN = "try { sessionStorage.setItem('ff-intro', '1'); } catch {}"
failed = []


def check(name, ok, got=""):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {got}")); ok or failed.append(name)


def page(b, w=1280, h=800, seen=False, language=None, late=False, init="", **kw):
    c = b.new_context(viewport={"width": w, "height": h}, **kw); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
    c.route("https://accounts.google.com/**", lambda r: r.abort()); c.route("**/socket.io/**", lambda r: r.abort())
    if seen: c.add_init_script(SEEN)
    if init: c.add_init_script(init)
    if language:
        def speak(route):
            body, n = re.subn(r"\(([\w$]+)=[\w$]+\.user\(\)\)==null\?void 0:\1\.language", f'"{language}"', route.fetch().text()); assert n >= 2, "the built script has changed: the language cannot be put in"
            route.fulfill(content_type="text/javascript", body=body)
        c.route("**/assets/index-*.js", speak)
    if late: c.route("**/landing-motion-*.js", lambda r: (time.sleep(1.5), r.continue_()))
    p = c.new_page(); p.errors = []; p.on("pageerror", lambda e: p.errors.append(str(e)[:160])); p.goto(BASE); p.wait_for_selector("h1", state="attached"); return c, p


over = lambda p: p.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth")
inert = lambda p: p.evaluate("document.getElementById('root').inert")
on_h1 = lambda p: p.evaluate("document.activeElement.tagName") == "H1"

def played(b):  # to its end
    c, p = page(b, init="window.seenHero = 0; const look = () => { const h = document.querySelector('h1'); if (h && !document.querySelector('.iv') && !window.ivCame) window.seenHero++; if (document.querySelector('.iv')) window.ivCame = 1; requestAnimationFrame(look); }; requestAnimationFrame(look);")
    p.wait_for_selector(".iv", timeout=3000); start = time.time()
    check("the hero is not painted before the opening", p.evaluate("window.seenHero") == 0, p.evaluate("window.seenHero"))
    check("the page is inert, the drawing hidden from readers, the button not", inert(p) and p.locator(".iv-s[aria-hidden=true]").count() == 1 and p.locator(".iv > button").count() == 1)
    p.keyboard.press("Tab"); check("Skip intro is the first thing reached by keyboard", p.evaluate("document.activeElement.textContent") == "Skip intro", p.evaluate("document.activeElement.textContent"))
    for ms in (1700, 3200, 5200): p.wait_for_timeout(max(0, ms - (time.time() - start) * 1000)); p.screenshot(path=str(OUT / f"intro-{ms}.png"))
    p.wait_for_selector(".iv", state="detached", timeout=4000); check("it ends within 6.5 seconds", time.time() - start < 6.7, time.time() - start)
    check("afterwards the page answers and the focus is on the h1", not inert(p) and on_h1(p)); p.wait_for_timeout(600)
    check("the h1 is visible", p.locator("h1").is_visible() and p.evaluate("document.querySelector('h1').innerText.replace(/\\s+/g, ' ').trim().toLowerCase()") == "answer first. then learn why.")
    p.locator(".hero-in .tk").click(); p.wait_for_timeout(900)
    check("Create account opens the form in that mode, with the first field focused and in view", p.evaluate("document.activeElement.id") == "em" and p.locator("#mode").inner_text().lower() == "create account" and p.evaluate("(r => r.top >= 0 && r.bottom <= innerHeight)(document.activeElement.getBoundingClientRect())"))
    p.locator('.hero-top a[href="#signin"]').click(); p.wait_for_timeout(900); check("Sign in opens the form in that mode", p.evaluate("document.activeElement.id") == "em" and p.locator("#mode").inner_text().lower() == "sign in")
    p.reload(); p.wait_for_selector("h1"); p.wait_for_timeout(400); check("a second load in the session has no opening", p.locator(".iv").count() == 0 and not inert(p)); check("no page errors", not p.errors, p.errors); c.close()


def ended(b):  # by the reader, and the cases where it must not play
    for how in ("Skip intro", "Escape"):
        c, p = page(b); p.wait_for_selector(".iv"); p.wait_for_timeout(500); p.keyboard.press("Escape") if how == "Escape" else p.get_by_role("button", name="Skip intro").click()
        p.wait_for_timeout(1300); check(f"{how} ends it: nothing left, focus on the h1, h1 shown", p.locator(".iv").count() == 0 and not inert(p) and on_h1(p) and p.evaluate("getComputedStyle(document.querySelector('h1 span span')).opacity") == "1"); c.close()
    c, p = page(b); p.wait_for_selector(".iv"); p.evaluate("location.hash = '#privacy'"); p.wait_for_timeout(300); check("leaving the page takes the opening and the inert state away", p.locator(".iv").count() == 0 and not inert(p) and not p.errors, p.errors); c.close()
    c, p = page(b); p.wait_for_selector(".iv"); p.emulate_media(reduced_motion="reduce"); p.wait_for_timeout(300); check("asking for less motion ends it", p.locator(".iv").count() == 0 and not inert(p)); c.close()
    for name, kw in (("reduced motion", {"reduced_motion": "reduce"}), ("a late motion file", {"late": True}), ("storage that refuses", {"init": "Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('refused'); } });"})):
        c, p = page(b, **kw); p.wait_for_timeout(2600); check(f"{name}: no opening, and the page is whole", p.locator(".iv").count() == 0 and not inert(p) and p.locator(".band li").count() == 3 and not p.errors, p.errors); c.close()


def kept(b):  # what the page must keep
    c, p = page(b, seen=True); p.wait_for_timeout(1500); p.screenshot(path=str(OUT / "hero-1280.png"))
    check("exactly one h1", p.locator("h1").count() == 1, p.locator("h1").count())
    check("the headline is on two lines at 1280 px", p.evaluate("(() => { const s = [...document.querySelectorAll('h1 > span > span')].map(e => e.getBoundingClientRect()), z = parseFloat(getComputedStyle(document.querySelector('h1')).fontSize); return s.length === 2 && s[1].top >= s[0].bottom - 2 && s.every(r => r.height < z * 1.5); })()"))
    for w in (1000, 1241, 1280, 1440, 1920):
        p.set_viewport_size({"width": w, "height": 800}); p.wait_for_timeout(150)
        clash = p.evaluate("(() => { const t = document.querySelector('.tkt').getBoundingClientRect(); return [...document.querySelectorAll('h1 span span, .hero .sub, .hero-in .tk')].filter(e => { const r = e.getBoundingClientRect(); return r.right > t.left - 8 && r.bottom > t.top - 8 && r.top < t.bottom && r.left < t.right; }).length; })()"); check(f"{w}px: the ticket covers no words", clash == 0 and over(p) <= 0, [clash, over(p)])
    p.set_viewport_size({"width": 1280, "height": 800}); p.wait_for_timeout(150)
    check("Create account is wholly on the first screen at 1280 by 800", p.evaluate("(r => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth)(document.querySelector('.hero-in .tk').getBoundingClientRect())"))
    wavy = "[...document.querySelectorAll('.lp a, .lp button')].filter(e => getComputedStyle(e).textDecorationStyle === 'wavy' && getComputedStyle(e).textDecorationLine !== 'none').length"
    p.locator('.hero-top a[href="#how"]').hover(); p.wait_for_timeout(350); check("no link has a wavy underline", p.locator(".lp .lk").count() > 5 and p.evaluate(wavy) == 0, p.evaluate(wavy))
    line = "getComputedStyle(document.querySelector('.hero-top a[href=\"#how\"]'), '::after').transform"; check("the line under a link is drawn on hover", p.evaluate(line) in ("none", "matrix(1, 0, 0, 1, 0, 0)"), p.evaluate(line))
    check("the strip is still, and is read out", p.evaluate("document.querySelector('.band').getAnimations({ subtree: true }).length") == 0 and p.locator("[aria-hidden] .band, .band[aria-hidden]").count() == 0 and p.locator(".band li").count() == 3)
    check("Pause is gone", p.get_by_role("button", name=re.compile("pause", re.I)).count() == 0)
    turn = "document.querySelector('.tkt > div').style.transform"; box = p.locator(".tkt").bounding_box()
    p.mouse.move(200, 400); p.wait_for_timeout(100); away = p.evaluate(turn); p.mouse.move(box["x"] + box["width"] * .8, box["y"] + 60, steps=4); p.wait_for_timeout(100); there = p.evaluate(turn)
    p.mouse.move(200, 400, steps=3); p.wait_for_timeout(600); check("the ticket turns only under the pointer and returns to rest", away == "" and "rotateX" in there and p.evaluate(turn) == "", [away, there, p.evaluate(turn)])
    check("the ticket is still at rest", p.evaluate("document.querySelector('.tkt').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length") == 0); c.close()


def widths(b):
    for language in ("English", "Hindi", "Telugu"):
        for w, h in ((320, 640), (360, 740), (1280, 800)):
            c, p = page(b, w, h, seen=True, language=None if language == "English" else language); p.wait_for_timeout(1500); wide = over(p)
            out = p.evaluate("[...document.querySelectorAll('.hero h1 span, .hero h1 b, .hero a, .hero button, .band li')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map(e => e.textContent)")
            p.screenshot(path=str(OUT / f"{language}-{w}.png")); check(f"{language} {w}px: no sideways scroll, nothing cut off", wide <= 0 and not out, [wide, out])
            if language != "English": check(f"{language} {w}px: the words are in that language and the headline stands still", bool(re.search("[\u0900-\u097f\u0c00-\u0c7f]", p.locator("h1").inner_text())) and p.locator("h1.en").count() == 0)
            c.close()
    for w, h in ((360, 640), (1280, 800)):
        c, p = page(b, w, h); p.wait_for_selector(".iv"); check(f"the opening at {w}px: no sideways scroll", over(p) <= 0, over(p)); p.wait_for_timeout(3000); p.screenshot(path=str(OUT / f"intro-small-{w}.png"))
        low = p.evaluate("innerHeight - document.querySelector('.iv-b').getBoundingClientRect().bottom"); check(f"the opening at {w}px: the drawing fits the screen", low >= 0, low); c.close()


PARTS = {"played": played, "ended": ended, "kept": kept, "widths": widths}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name in os.getenv("PART", " ".join(PARTS)).split(): PARTS[name](b)
    b.close()
print(f"{len(failed)} failed; screenshots in {OUT}")
sys.exit(1 if failed else 0)
