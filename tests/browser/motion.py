"""The five moments (docs/MOTION.md), played at 390 and 1440 px. Records long tasks (over 50 ms) and frame gaps (over 25 ms) for each, and LCP and CLS
for the landing page. Chromium runs with the processor slowed four times; WebKit has no such control, so it runs at full
speed, and it records no long tasks or layout shifts. It also checks what must stay true: find, focus, links, reduced motion and a clean exit from the page.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/motion.py          # videos and the contact sheet go to OUT
"""
import json, os, pathlib, shutil, subprocess, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, check_answer, fixtures, user

OUT = pathlib.Path(os.getenv("OUT", pathlib.Path(__file__).parents[2] / ".claude/plan/motion")); OUT.mkdir(parents=True, exist_ok=True)
ENGINES = os.getenv("ENGINES", "chromium webkit").split()
WATCH = """window.m = { long: [], gaps: [], lcp: 0, cls: 0 }; let last = 0; const tick = t => { if (last && t - last > 25) m.gaps.push(Math.round(t - last)); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
for (const [type, f] of [['longtask', e => m.long.push(Math.round(e.duration))], ['largest-contentful-paint', e => { m.lcp = Math.round(e.startTime); }], ['layout-shift', e => { if (!e.hadRecentInput) m.cls += e.value; }]])
  try { if (PerformanceObserver.supportedEntryTypes.includes(type)) new PerformanceObserver(l => l.getEntries().forEach(f)).observe({ type, buffered: true }); } catch {}"""
rows, failed = [], []
def check(ok, what): ok or failed.append(what)


def hero(p, w):
    if w > 500:
        for x, y in ((300, 200), (1200, 250), (900, 700), (400, 500)): p.mouse.move(x, y, steps=12); p.wait_for_timeout(120)
    p.wait_for_timeout(7000)  # the opening, then the headline


def story(p, w):
    p.mouse.move(w / 2, 400); p.evaluate("document.querySelector('#ten-steps').scrollIntoView({ behavior: 'instant' })"); p.wait_for_timeout(500)
    end = p.evaluate("(() => { const r = document.querySelector('.steps li:last-child').getBoundingClientRect(); return r.top + scrollY - innerHeight * .3; })()")
    while p.evaluate("scrollY") < end - 5:
        was = p.evaluate("scrollY"); p.mouse.wheel(0, 90); p.wait_for_timeout(45)
        if p.evaluate("scrollY") == was: p.wait_for_timeout(120)
        if p.evaluate("scrollY") == was: break
    p.wait_for_timeout(700); check(p.locator(".n-days").inner_text() == "7" and p.locator('.hole[data-on="1"]').count() == 10, f"story {w}: it did not end on the plan")


def theme(p, w):
    for _ in range(2): p.locator(".theme-toggle").first.click(); p.wait_for_timeout(1900)


def touch(p, x0, x1, y, steps=9, pause=12):
    """A finger moving sideways, as pointer events, which is how the card is written; works in both engines."""
    p.evaluate("""async ([x0, x1, y, n, pause]) => { const el = document.elementFromPoint(x0, y), fire = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: y }));
      const cap = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {}; fire('pointerdown', x0);
      for (let i = 1; i <= n; i++) { await new Promise(r => setTimeout(r, pause)); fire('pointermove', x0 + (x1 - x0) * i / n); } fire('pointerup', x1); Element.prototype.setPointerCapture = cap; }""", [x0, x1, y, steps, pause])


def cards(p, w):
    def turn():
        p.locator(".cert .rl button").first.click(); p.locator('.fc[data-side="back"]').wait_for(); p.wait_for_timeout(450)
    box = p.locator(".fc").bounding_box(); y = box["y"] + 40; a = box["x"] + box["width"] * .3
    for k in range(10): p.mouse.move(a + k * 14, y + k * 4); p.wait_for_timeout(20)
    turn(); touch(p, a, a + 40, y, 8, 30); p.wait_for_timeout(450); check(p.locator('.fc[data-side="back"]').count() == 1, f"cards {w}: a small slip rated the card")
    n = p.locator(".pcount .N").inner_text(); touch(p, a, a + box["width"] * .6, y); p.wait_for_timeout(700); check(p.locator(".pcount .N").inner_text() != n, f"cards {w}: a swipe did not rate the card")
    turn(); p.locator(".grades button").nth(2).click(); p.wait_for_timeout(800)


def stamp(p, w):
    for _ in range(12):
        if p.locator(".ink").count(): break
        if p.locator("button.op").count():
            check_answer(p, 0); p.wait_for_timeout(150); p.locator("section button.tk").last.click()
        else: p.locator(".cert .rl button").first.click(); p.locator(".grades button").nth(2).wait_for(); p.locator(".grades button").nth(2).click()
        p.wait_for_timeout(450)
    check(p.locator(".ink").count() == 1, f"stamp {w}: the review did not finish"); p.wait_for_timeout(700)


MOMENTS = [("1-hero", hero, "", False), ("2-story", story, "", False), ("3-day-and-evening", theme, "#app/today", True), ("4-flashcards", cards, "#app/session?new=1&minutes=25&mode=both", True), ("5-stamp", stamp, "#app/session?new=1&minutes=25&mode=both", True)]
def page(b, w, signed, record=None, intro=False, **kw):
    c = b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, timezone_id="Asia/Kolkata", **({"record_video_dir": str(record), "record_video_size": {"width": w, "height": 900 if w > 500 else 844}} if record else {}), **kw)
    if signed: u = user(); u["stopHour"] = 23; c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(u))});if(!localStorage.getItem('ff.evening'))localStorage.setItem('ff.evening','off');"); c.route("**/api/**", fixtures)
    else: c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
    c.route("**/socket.io/**", lambda r: r.abort()); c.add_init_script(WATCH)
    if not intro: c.add_init_script("try { sessionStorage.setItem('ff-intro', '1') } catch {}")  # the opening is played and measured in the first moment only
    p = c.new_page(); p.errors = []; p.on("pageerror", lambda e: p.errors.append(str(e)[:120])); return c, p


def truths(b, engine):
    # reduced motion: static, complete, and the GSAP file is never asked for
    c, p = page(b, 1440, False, reduced_motion="reduce"); asked = []; p.on("request", lambda r: asked.append(r.url)); p.goto(BASE); p.wait_for_timeout(900)
    check(not any("landing-motion" in u for u in asked) and p.locator("[data-live]").count() == 0 and p.locator(".steps li").count() == 10 and p.locator(".n-days").inner_text() == "7", f"{engine}: reduced motion is not static and complete")
    c.close()
    c, p = page(b, 1440, False); p.goto(BASE); p.wait_for_timeout(2200)
    check(p.evaluate("document.querySelector('h1').childNodes.length === 1 && document.querySelector('h1').textContent") == "Answer first. Then learn why.", f"{engine}: the headline is not plain text after it has moved")
    check(p.evaluate("window.find ? (getSelection().removeAllRanges(), find('Weak topics are found')) : true"), f"{engine}: Find does not reach the steps")
    p.evaluate("scrollTo({ top: 0, behavior: 'instant' })"); p.locator('a[href="#ten-steps"]').click(); p.wait_for_timeout(1500); check(abs(p.evaluate("document.querySelector('#ten-steps').getBoundingClientRect().top")) < 4, f"{engine}: the link to the steps lands elsewhere")
    p.get_by_role("button", name="Return to sign in").or_(p.get_by_role("link", name="Return to sign in")).focus(); p.wait_for_timeout(2500); check(p.evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"), f"{engine}: focus is not brought into view")
    p.locator(".rm input").check(); p.wait_for_timeout(400); check(p.locator("[data-live],.pin-spacer").count() == 0 and p.locator(".n-days").inner_text() == "7" and p.evaluate("localStorage.getItem('ff.motion')") == "reduce", f"{engine}: Reduce motion did not take the scene down")
    p.locator(".rm input").uncheck(); p.wait_for_timeout(500); check(p.locator("[data-live]").count() == 1, f"{engine}: the scene did not return")
    p.evaluate("scrollTo(0, 2500)"); p.evaluate("location.hash = '#privacy'"); p.wait_for_timeout(500); check(p.locator(".pin-spacer,.stage").count() == 0 and not p.errors, f"{engine}: leaving the page left something behind {p.errors}"); c.close()


with sync_playwright() as pw:
    for engine in ENGINES:
        b = getattr(pw, engine).launch()
        for w in (1440, 390):
            for name, play, at, signed in MOMENTS:
                # Measured without a recording, then played again for the video, so that the recorder's own work is not counted.
                for film in ((False, True) if engine == "chromium" else (False,)):
                    raw = OUT / "raw"; c, p = page(b, w, signed, raw if film else None, has_touch=w < 500, intro=name == "1-hero")
                    if engine == "chromium" and not film: c.new_cdp_session(p).send("Emulation.setCPUThrottlingRate", {"rate": 4})
                    try:
                        p.goto(BASE + at)
                        if name != "1-hero": p.wait_for_selector({"2-story": ".story[data-live]", "3-day-and-evening": ".theme-toggle"}.get(name, ".fc")); p.wait_for_timeout(1800); load = p.evaluate("({ lcp: m.lcp, cls: m.cls })"); p.evaluate("m.long.length = m.gaps.length = 0")
                        play(p, w); got = p.evaluate("m"); check(not p.errors, f"{engine} {name} {w}: {p.errors}")
                        if not film: rows.append([engine, w, name, got["long"], got["gaps"], got["lcp"] if name == "1-hero" else "", round(got["cls"], 4) if not signed else ""])
                    except Exception as e: failed.append(f"{engine} {name} {w}: {str(e)[:300]}")
                    video = p.video; c.close()
                    if film: video.save_as(str(OUT / f"{name}-{w}.webm")); shutil.rmtree(raw, ignore_errors=True)
        truths(b, engine)
        if engine == "chromium": # the story in twelve frames
            c, p = page(b, 1440, False); p.goto(BASE); p.wait_for_timeout(2000); top, h = p.evaluate("(() => { const a = document.querySelector('.steps li').getBoundingClientRect(), z = document.querySelector('.steps li:last-child').getBoundingClientRect(); return [a.top + scrollY, z.bottom - a.top]; })()")
            frames = OUT / "frames"; frames.mkdir(exist_ok=True)
            for i, q in enumerate((.5, 1.5, 2.3, 2.6, 3.35, 4.6, 5.5, 6.7, 7.35, 8.7, 9.45, 9.98)): p.evaluate(f"scrollTo({{ top: {top - 594 + h * q / 10}, behavior: 'instant' }})"); p.wait_for_timeout(800); p.screenshot(path=str(frames / f"{i:02}.png"))
            c.close(); done = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(frames / "%02d.png"), "-vf", "scale=640:-1,tile=4x3", "-frames:v", "1", str(OUT / "story-contact-sheet.png")]); check(done.returncode == 0, "the contact sheet was not made"); shutil.rmtree(frames)
        b.close()
print("| Engine | Width | Moment | Long tasks over 50 ms | Frame gaps over 25 ms | LCP | CLS |\n|---|---|---|---|---|---|---|")
some = lambda x: f"{len(x)}, longest {max(x)} ms" if x else "none"
for e, w, n, long, gaps, lcp, cls in rows: print(f"| {e}{', 4x slower' if e == 'chromium' else ''} | {w} | {n} | {some(long) if e == 'chromium' else 'not reported by the engine'} | {some(gaps)} | {f'{lcp} ms' if lcp else ''} | {cls if e == 'chromium' else 'not reported' if cls != '' else ''} |")
for f in failed: print("FAIL", f)
sys.exit(1 if failed else 0)
