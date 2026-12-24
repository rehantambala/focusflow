"""The landing page, the road to exam day, with the API answered by a stand-in: the opening plays once in a session, reduced motion never asks for the
motion file, the steps and the account card come at their places, the example question works by pointer and keyboard, axe finds nothing, text and
its ground keep their contrast, and nothing scrolls sideways at 320, 390 and 1280 px in three languages.
A signed-out visitor is always shown English, so Hindi and Telugu are put in by changing the built script on its way to the browser.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/landing_road.py
PART=opening, still, road, stations, question, axe or widths runs one part, and LANGUAGES=Hindi one language of widths, so that they can run side by side. Screenshots go to OUT; those of the stations go to docs/test-shots, which git does not track."""
import os, pathlib, re, sys, tempfile, time
from playwright.sync_api import sync_playwright

BASE = os.getenv("BASE", "http://localhost:4173/")
OUT = pathlib.Path(os.getenv("OUT", tempfile.mkdtemp(prefix="landing-"))); OUT.mkdir(parents=True, exist_ok=True)
AXE = (pathlib.Path(__file__).parents[2] / "client/node_modules/axe-core/axe.min.js").read_text()
SEEN = "try { sessionStorage.setItem('ff-intro', '1'); } catch {}"
failed = []


def check(name, ok, got=""):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {got}")); ok or failed.append(name)


def page(b, w=1280, h=800, seen=True, language=None, late=False, init="", **kw):
    c = b.new_context(viewport={"width": w, "height": h}, **kw); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
    c.route("https://accounts.google.com/**", lambda r: r.abort()); c.route("**/socket.io/**", lambda r: r.abort())
    if seen: c.add_init_script(SEEN)
    if init: c.add_init_script(init)
    if language:
        def speak(route):
            body, n = re.subn(r"\(([\w$]+)=[\w$]+\.user\(\)\)==null\?void 0:\1\.language", f'"{language}"', route.fetch().text()); assert n >= 2, "the built script has changed: the language cannot be put in"
            route.fulfill(content_type="text/javascript", body=body)
        c.route("**/assets/index-*.js", speak)
    if late: c.route("**/landing-motion-*.js", lambda r: (time.sleep(1.2), r.continue_()))
    p = c.new_page(); p.errors = []; p.asked = []; p.on("pageerror", lambda e: p.errors.append(str(e)[:160])); p.on("request", lambda r: p.asked.append(r.url)); p.goto(BASE); p.wait_for_selector("h1", state="attached"); return c, p


over = lambda p: p.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth")
seen = lambda p, sel: float(p.evaluate("s => getComputedStyle(document.querySelector(s)).opacity", sel))
cap = lambda p, text: float(p.evaluate("t => getComputedStyle([...document.querySelectorAll('.cap')].find(c => c.querySelector('h2').textContent === t)).opacity", text))
focus = lambda p: p.evaluate("document.activeElement.textContent || document.activeElement.id")
def go(p, at):
    p.evaluate("P => scrollTo({ top: P * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })", at); p.wait_for_timeout(1300)


def opening(b):
    watch = "window.first = null; const look = () => { const r = document.querySelector('.lp'); if (r && window.first === null) window.first = r.dataset.live + r.dataset.intro; requestAnimationFrame(look); }; requestAnimationFrame(look);"
    c, p = page(b, seen=False, init=watch); p.wait_for_selector(".lp[data-intro]", timeout=2000); start = time.time()
    check("the opening is there at the first paint, so the headline is not shown and taken away", p.evaluate("window.first") == "11", p.evaluate("window.first"))
    used = p.evaluate("""document.getAnimations().filter(a => a.effect.target.closest('.lp')).map(a => ({ end: a.effect.getComputedTiming().endTime, props: a.effect.getKeyframes().flatMap(k => Object.keys(k)).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)) }))""")
    check("the opening moves transform and opacity only", used and {x for a in used for x in a["props"]} <= {"transform", "opacity"}, used)
    check("it ends inside 2.6 seconds", max(a["end"] for a in used if a["end"]  is not None and a["end"] < 1e6) < 2600, [a["end"] for a in used]); p.wait_for_timeout(700); p.screenshot(path=str(OUT / "opening.png"))
    p.wait_for_selector(".lp:not([data-intro])", timeout=3000); check("its mark is gone after it", time.time() - start < 3.2, time.time() - start); check("the session is noted", p.evaluate("sessionStorage.getItem('ff-intro')") == "1")
    check("nothing else is stored in the session", p.evaluate("Object.keys(sessionStorage).join()") == "ff-intro", p.evaluate("Object.keys(sessionStorage).join()"))
    p.reload(); p.wait_for_selector(".lp[data-live]"); p.wait_for_timeout(300); check("a second load in the session has no opening", p.evaluate("window.first") == "1undefined" and not p.errors, [p.evaluate("window.first"), p.errors]); c.close()
    for name, kw in (("a late motion file", {"late": True}), ("storage that refuses", {"init": "Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('refused'); } });"})):
        c, p = page(b, seen=False, **kw); p.wait_for_timeout(1700); check(f"{name}: no opening, and the page works", p.locator(".lp[data-live]:not([data-intro])").count() == 1 and not p.errors, p.errors)
        if "late" in kw: check("an opening that was not played is not noted", p.evaluate("sessionStorage.getItem('ff-intro')") is None)
        c.close()


def still(b):  # reduced motion, and the page being left
    c, p = page(b, seen=False, reduced_motion="reduce"); p.wait_for_timeout(900)
    check("reduced motion never asks for the motion file", not [u for u in p.asked if "landing-motion" in u]); check("and notes nothing", p.evaluate("sessionStorage.length") == 0)
    check("the still page has everything: one h1, four steps, the card", p.locator("h1").count() == 1 and p.locator(".cap h2").count() == 4 and all(p.locator(s).is_visible() for s in ("h1", ".wm", ".cap >> nth=3", "#em", "form.signin button[type=submit]")))
    check("nothing moves", p.evaluate("document.getAnimations().filter(a => a.playState === 'running').length") == 0); before = p.locator(".cap h2").all_inner_texts()
    p.locator(".try button").click(); p.locator("[role=radio]").nth(0).click(); p.get_by_role("radio", name="Fairly sure").click(); p.wait_for_timeout(100)
    check("the question works without motion", "not quite" in p.locator(".vd h2").inner_text().lower() and "zero speed" in p.locator(".vd").inner_text(), p.locator(".vd").inner_text()); p.keyboard.press("Escape")
    p.locator(".rm input").uncheck(); p.wait_for_selector(".lp[data-live]"); p.wait_for_timeout(300); p.evaluate("scrollTo(0, 2500)"); p.wait_for_timeout(900)
    p.locator(".rm input").focus(); p.keyboard.press("Space"); p.wait_for_timeout(400)
    check("Reduce motion turns the road back into the still page", p.locator("[data-live]").count() == 0 and p.locator(".cap h2").all_inner_texts() == before and p.evaluate("[...document.querySelectorAll('.rd *')].filter(e => e.style.transform || e.style.opacity).length") == 0)
    p.evaluate("location.hash = '#privacy'"); p.wait_for_timeout(300); check("leaving the page raises no error", not p.errors, p.errors); c.close()


def road(b):
    c, p = page(b); p.wait_for_timeout(500); read = "document.querySelector('.cl i').style.transform"; one = p.evaluate(read); p.wait_for_timeout(300); two = p.evaluate(read)
    check("the road drifts at the start", one != two, [one, two]); p.locator(".try button").click(); p.wait_for_timeout(100); one = p.evaluate(read); p.wait_for_timeout(300); check("and holds while the question is open", p.evaluate(read) == one); p.keyboard.press("Escape")
    p.wait_for_timeout(300); one = p.evaluate(read); p.wait_for_timeout(200); check("and drifts again after it", p.evaluate(read) != one)
    for at, text in ((.26, "Answer first."), (.44, "Say how sure you are."), (.62, "Then learn why."), (.82, "Planned to your exam day.")):
        go(p, at); others = p.evaluate("[...document.querySelectorAll('.cap')].filter(c => +getComputedStyle(c).opacity > 0).length"); check(f"at {at} the caption is “{text}”, alone", cap(p, text) > .99 and others == 1, [cap(p, text), others])
    one = p.evaluate(read); p.wait_for_timeout(300); check("the road is still when the page is", p.evaluate(read) == one)
    go(p, 1); check("at the end the card is shown, with no days left", seen(p, ".end") == 1 and p.locator(".days .n").inner_text() == "0")
    go(p, 0); p.get_by_role("button", name="Sign in", exact=True).first.click(); p.wait_for_timeout(1400); check("Sign in travels to the card, in that mode", focus(p) == "em" and seen(p, ".end") == 1 and p.locator("#mode").inner_text().lower() == "sign in")
    go(p, 0); p.get_by_role("button", name="Create account").first.click(); p.wait_for_timeout(1400); check("Create account travels to the card, in that mode", focus(p) == "em" and seen(p, ".end") == 1 and "create" in p.locator("#mode").inner_text().lower())
    go(p, 0); p.evaluate("document.activeElement.blur()"); p.locator(".try button").focus(); p.keyboard.press("Tab"); p.wait_for_timeout(1400); check("the keyboard is never left on a card that cannot be seen", focus(p) == "em" and seen(p, ".end") == 1, [focus(p), seen(p, ".end")])
    p.locator("#em").fill("qa-road@example.com"); p.locator("#pw").fill("a long passphrase 1"); p.locator("form.signin button[type=submit]").click(); p.wait_for_timeout(400); check("a refused sign-up says why, in the card", "Sign in to continue" in p.locator(".end").inner_text()); check("no page errors", not p.errors, p.errors); c.close()


def stations(b):
    """Each word at its station. On the screen it is about 0.61 of its laid-out width, because it stands 520 px behind the glass (perspective 800 px)."""
    shots = pathlib.Path(__file__).parents[2] / "docs/test-shots"; shots.mkdir(exist_ok=True)
    word = "i => { const e = document.querySelectorAll('.ext')[i]; return { text: e.textContent, laid: e.offsetWidth, font: parseFloat(e.style.fontSize), screen: Math.round(e.getBoundingClientRect().width), seen: +e.parentElement.style.opacity, hidden: getComputedStyle(e).visibility === 'hidden' }; }"
    for w, h, share in ((1413, 840, 1.2), (390, 844, 1.1)):
        c, p = page(b, w, h); p.wait_for_timeout(400)
        for i, at in enumerate((.26, .44, .62, .82)):
            go(p, at); got = p.evaluate(word, i); print(f"     {w}px at {at}: {got}"); p.screenshot(path=str(shots / f"{w}-{int(at * 100)}.png"))
            check(f"{w}px at {at}: the word is in full view, laid out at least {share} screens wide or at the 520 px limit", got["seen"] == 1 and (got["laid"] >= share * w or got["font"] == 520), got); check(f"{w}px at {at}: no sideways scroll", over(p) <= 0, over(p))
            go(p, at + .05); gone = p.evaluate(word, i); print(f"     {w}px at {at + .05:.2f}: {gone['text']} opacity {gone['seen']}"); check(f"{w}px at {at + .05:.2f}: the word that was passed is gone", gone["seen"] < .02 and gone["hidden"], gone)
        go(p, .035); check(f"{w}px: the hint is gone after 0.03", seen(p, ".hint") == 0, seen(p, ".hint")); c.close()
    c, p = page(b, seen=False); p.wait_for_selector(".lp[data-intro]"); p.wait_for_timeout(2700); go(p, .035); check("and it is gone after the opening has played", seen(p, ".hint") == 0, seen(p, ".hint")); c.close()


def question(b):
    c, p = page(b); before = len(p.asked); button = p.locator(".try button"); button.focus(); p.keyboard.press("Enter"); d = p.get_by_role("dialog")
    check("the question is a modal dialog, and the focus is in it", d.get_attribute("aria-modal") == "true" and p.evaluate("!!document.activeElement.closest('dialog')")); check("the certainty waits for an answer", p.get_by_role("radio", name="Certain").is_disabled())
    p.locator("[role=radio]").nth(1).click(); check("answers and certainty are radio groups", p.get_by_role("radiogroup").count() == 2 and p.locator("[role=radio]").nth(1).get_attribute("aria-checked") == "true")
    inside = []
    for key in ["Tab"] * 5 + ["Shift+Tab"] * 5: p.keyboard.press(key); inside.append(p.evaluate("!!document.activeElement.closest('dialog')"))
    check("Tab and Shift+Tab stay in the dialog", all(inside), inside)
    p.get_by_role("radio", name="Certain").click(); p.wait_for_timeout(1400); check("B and Certain: the verdict is Correct., on teal, and has the focus", focus(p) == "Correct." and p.locator(".vd[data-right]").count() == 1, focus(p)); p.screenshot(path=str(OUT / "verdict.png"))
    p.get_by_role("button", name="Try again").click(); p.wait_for_timeout(200); check("Try again starts afresh", p.locator(".vd, [aria-checked=true]").count() == 0 and p.evaluate("document.activeElement.getAttribute('role')") == "radio")
    p.keyboard.press("ArrowRight"); p.keyboard.press("ArrowRight"); check("the arrows move without choosing", p.locator("[aria-checked=true]").count() == 0); p.keyboard.press("Space"); p.keyboard.press("Tab"); p.keyboard.press("Space"); p.wait_for_timeout(900)
    check("by keyboard, C and Guessing: Not quite., and the kicker says so", focus(p) == "Not quite." and "guessing, and the answer was b" in p.locator(".vd").inner_text().lower())
    p.keyboard.press("Escape"); p.wait_for_timeout(100); check("Escape closes it and returns the focus", p.locator("dialog[open]").count() == 0 and focus(p) == "Try one question", focus(p))
    button.click(); check("it opens afresh", p.locator(".vd, [aria-checked=true]").count() == 0); p.locator("[role=radio]").nth(1).click(); p.get_by_role("radio", name="Guessing").click(); p.wait_for_timeout(1200); p.get_by_role("button", name="Do this with your own notes").click(); p.wait_for_timeout(1400)
    check("Do this with your own notes goes to the account card", focus(p) == "em" and seen(p, ".end") == 1); check("the question sent nothing", not [u for u in p.asked[before:] if "/api/" in u], p.asked[before:]); check("and stored nothing", p.evaluate("Object.keys(localStorage).concat(Object.keys(sessionStorage)).join()") == "ff-intro", p.evaluate("Object.keys(localStorage).join()")); check("no page errors", not p.errors, p.errors); c.close()


def axe(b):
    run = """async src => { if (!window.axe) (0, eval)(src); const a = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }); return a.violations.map(v => v.id + ' ' + v.nodes.map(n => n.target.join(' ')).join(', ')); }"""
    small = """[...document.querySelectorAll('.lp button, .lp a:not(.skip), .lp label.rm, .lp input:not([type=checkbox])')].filter(e => e.checkVisibility() && !e.closest('[inert]')).filter(e => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map(e => e.textContent)"""
    for w, h in ((1280, 800), (390, 844)):
        c, p = page(b, w, h); p.wait_for_timeout(500)
        for at in (0, .44, 1): go(p, at); got = p.evaluate(run, AXE); check(f"axe at {w}px, {at}: clean", not got, got)
        got = p.evaluate(small); check(f"{w}px: every target is at least 44 px", not got, got)
        p.locator(".try button").click(); p.wait_for_timeout(200); got = p.evaluate(run, AXE); check(f"axe at {w}px, the question: clean", not got, got); got = p.evaluate(small.replace(".lp button", "dialog button").replace(".lp ", "dialog ")); check(f"{w}px: targets in the question", not got, got)
        p.locator("[role=radio]").nth(0).click(); p.get_by_role("radio", name="Certain").click(); p.wait_for_timeout(1300); got = p.evaluate(run, AXE); check(f"axe at {w}px, the verdict: clean", not got, got); c.close()


def widths(b):
    cut = "[...document.querySelectorAll('.pill *, .head *, .try *, .cap *, .end-m *, dialog[open] *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.vd > i') && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.textContent)"
    for language in os.getenv("LANGUAGES", "English Hindi Telugu").split():
        for w, h in ((320, 640), (390, 844), (1280, 800)):
            c, p = page(b, w, h, language=None if language == "English" else language); p.wait_for_timeout(500); wide, out = [], []
            for at in (0, .26, .44, .62, .82, 1): go(p, at); wide.append(over(p)); out += p.evaluate(cut); p.screenshot(path=str(OUT / f"{language}-{w}-{int(at * 100):03}.png"))
            p.locator(".try button").click(); p.wait_for_timeout(200); out += p.evaluate(cut); p.screenshot(path=str(OUT / f"{language}-{w}-question.png"))
            p.locator("[role=radio]").nth(0).click(); p.locator("[role=radio]").nth(6).click(); p.wait_for_timeout(1200); out += p.evaluate(cut); p.screenshot(path=str(OUT / f"{language}-{w}-verdict.png"))
            check(f"{language} {w}px: no sideways scroll, nothing cut off", max(wide) <= 0 and not out, [wide, out[:4]]); words = p.evaluate("[...document.querySelectorAll('.wd > *')].filter(e => e.offsetWidth).map(e => e.offsetWidth)"); limit = w * (1.2 if w < 760 else 1.3); check(f"{language} {w}px: the words fit their limit", max(words) <= limit * 1.02, [words, limit])
            if language != "English": check(f"{language} {w}px: the words are in that language, and not narrowed", bool(re.search("[\u0900-\u097f\u0c00-\u0c7f]", p.locator("h1").inner_text())) and p.locator(".lp.en").count() == 0)
            c.close()


PARTS = {"opening": opening, "still": still, "road": road, "stations": stations, "question": question, "axe": axe, "widths": widths}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name in os.getenv("PART", " ".join(PARTS)).split(): PARTS[name](b)
    b.close()
print(f"{len(failed)} failed; screenshots in {OUT}")
sys.exit(1 if failed else 0)
