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
STEPS = 10  # the steps of client/src/landing/story.js
rows, failed = [], []
def check(ok, what): ok or failed.append(what)


def hero(p, w):
    if w > 500:
        for x, y in ((300, 200), (1200, 250), (900, 700), (400, 500)): p.mouse.move(x, y, steps=12); p.wait_for_timeout(120)
    p.wait_for_timeout(3500)  # the opening, then the road drifting


def road(p, w):
    p.mouse.move(w / 2, 400); end = p.evaluate("document.documentElement.scrollHeight - innerHeight")
    while p.evaluate("scrollY") < end - 5:
        was = p.evaluate("scrollY"); p.mouse.wheel(0, 90); p.wait_for_timeout(45)
        if p.evaluate("scrollY") == was: p.wait_for_timeout(120)
        if p.evaluate("scrollY") == was: break
    p.wait_for_timeout(900); check(p.locator(".trav .big-n").text_content() == "0" and p.locator(".trav").get_attribute("data-n") == "none", f"road {w}: the days did not count down to none")
    check(p.evaluate("(() => { const f = document.querySelector('.foot').getBoundingClientRect(), g = document.querySelector('.gate').getBoundingClientRect(); return f.top < g.bottom && f.bottom <= innerHeight + 1; })()"), f"road {w}: it did not end at the footer, over the foot of the drawing")


def theme(p, w):
    pick = p.get_by_label("Evening colours")
    for v, want in (("on", "evening"), ("off", None)): pick.click(); p.get_by_role("option", name={"on": "Always on", "off": "Off"}[v], exact=True).click(); p.wait_for_timeout(1900); check(p.evaluate("document.documentElement.dataset.theme || null") in ((want,) if want else (None, "day", "")), f"theme {w}: {v} did not change the colours")


def cards(p, w):
    lift = lambda: (p.locator(".sheet-c").click(), p.wait_for_timeout(700))
    lift(); check(p.locator(".sheet[data-open]").count() == 1, f"cards {w}: the sheet did not lift"); p.locator(".sure").nth(2).click(); p.wait_for_timeout(800); check("Card 2" in p.locator(".q-k").inner_text(), f"cards {w}: the card was not rated"); lift()


def review(p, w):
    for _ in range(12):
        if p.locator(".lg").count(): break
        if p.locator(".ops .op").count(): check_answer(p, 0); p.wait_for_timeout(150); p.locator(".sd .tk").click()
        else: p.locator(".sheet-c").click(); p.locator(".sheet[data-open]").wait_for(); p.locator(".sure").nth(2).click()
        p.wait_for_timeout(450)
    check(p.locator(".lg").count() == 1, f"review {w}: the review did not finish"); p.wait_for_timeout(700)


MOMENTS = [("1-hero", hero, "", False), ("2-road", road, "", False), ("3-day-and-evening", theme, "#app/settings", True), ("4-cards", cards, "#app/session?new=1&minutes=25&mode=both", True), ("5-review", review, "#app/session?new=1&minutes=25&mode=both", True)]
def page(b, w, signed, record=None, intro=False, **kw):
    c = b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}, timezone_id="Asia/Kolkata", **({"record_video_dir": str(record), "record_video_size": {"width": w, "height": 900 if w > 500 else 844}} if record else {}), **kw)
    if signed: u = user(); u["stopHour"] = 23; c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(u))});if(!localStorage.getItem('ff.evening'))localStorage.setItem('ff.evening','off');"); c.route("**/api/**", fixtures)
    else: c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
    c.route("https://accounts.google.com/**", lambda r: r.abort()); c.route("**/socket.io/**", lambda r: r.abort()); c.add_init_script(WATCH)
    if not intro: c.add_init_script("try { sessionStorage.setItem('ff-intro', '1') } catch {}")  # the opening is played and measured in the first moment only
    p = c.new_page(); p.errors = []; p.on("pageerror", lambda e: p.errors.append(str(e)[:120])); return c, p


def truths(b, engine):
    # reduced motion: static, complete, and the motion file is never asked for
    c, p = page(b, 1440, False, reduced_motion="reduce"); asked = []; p.on("request", lambda r: asked.append(r.url)); p.goto(BASE); p.wait_for_timeout(900)
    check(not any("landing-motion" in u for u in asked) and p.locator("[data-live]").count() == 0 and p.locator(".stp li h3:visible").count() == p.locator(".stp li").count() == STEPS and p.locator(".trav:visible, .intro:visible").count() == 0, f"{engine}: reduced motion is not static and complete"); c.close()
    c, p = page(b, 1440, False); p.goto(BASE); p.wait_for_timeout(1500)
    check(p.evaluate("document.querySelector('h1').textContent") == "Answer first. Then learn why.", f"{engine}: the headline is not plain text")
    p.locator("#pw").focus(); p.wait_for_timeout(1800); check(p.evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(document.querySelector('.gate')).opacity === '1'; })()"), f"{engine}: focus is not brought into view")
    p.locator(".rm input").check(); p.wait_for_timeout(400); check(p.locator("[data-live]").count() == 0 and p.evaluate("localStorage.getItem('ff.motion')") == "reduce", f"{engine}: Reduce motion did not take the road down")
    p.locator(".rm input").uncheck(); p.wait_for_timeout(500); check(p.locator("[data-live]").count() == 1, f"{engine}: the road did not return")
    p.evaluate("scrollTo(0, 2500)"); p.evaluate("location.hash = '#privacy'"); p.wait_for_timeout(1400); check(p.locator(".lp").count() == 0 and not p.errors, f"{engine}: leaving the page left something behind {p.errors}"); c.close()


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
                        if name != "1-hero": p.wait_for_selector({"2-road": ".lp[data-live]", "3-day-and-evening": ".setg .sel"}.get(name, ".sheet")); p.wait_for_timeout(1800); load = p.evaluate("({ lcp: m.lcp, cls: m.cls })"); p.evaluate("m.long.length = m.gaps.length = 0")
                        play(p, w); got = p.evaluate("m"); check(not p.errors, f"{engine} {name} {w}: {p.errors}")
                        if not film: rows.append([engine, w, name, got["long"], got["gaps"], got["lcp"] if name == "1-hero" else "", round(got["cls"], 4) if not signed else ""])
                    except Exception as e: failed.append(f"{engine} {name} {w}: {str(e)[:300]}")
                    video = p.video; c.close()
                    if film: video.save_as(str(OUT / f"{name}-{w}.webm")); shutil.rmtree(raw, ignore_errors=True)
        truths(b, engine)
        if engine == "chromium": # the road in twelve frames
            c, p = page(b, 1440, False); p.goto(BASE); p.wait_for_timeout(1500); frames = OUT / "frames"; frames.mkdir(exist_ok=True)
            for i in range(12): p.evaluate("q => scrollTo({ top: q * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })", i / 11); p.wait_for_timeout(1100); p.screenshot(path=str(frames / f"{i:02}.png"))
            c.close(); done = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(frames / "%02d.png"), "-vf", "scale=640:-1,tile=4x3", "-frames:v", "1", str(OUT / "road-contact-sheet.png")]); check(done.returncode == 0, "the contact sheet was not made"); shutil.rmtree(frames)
        b.close()
print("| Engine | Width | Moment | Long tasks over 50 ms | Frame gaps over 25 ms | LCP | CLS |\n|---|---|---|---|---|---|---|")
some = lambda x: f"{len(x)}, longest {max(x)} ms" if x else "none"
for e, w, n, long, gaps, lcp, cls in rows: print(f"| {e}{', 4x slower' if e == 'chromium' else ''} | {w} | {n} | {some(long) if e == 'chromium' else 'not reported by the engine'} | {some(gaps)} | {f'{lcp} ms' if lcp else ''} | {cls if e == 'chromium' else 'not reported' if cls != '' else ''} |")
for f in failed: print("FAIL", f)
sys.exit(1 if failed else 0)
