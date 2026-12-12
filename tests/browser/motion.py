"""Plays each signature moment at 390 px and on a desktop with the processor slowed four times (Chromium), prints the long tasks
(over 50 ms) seen during each, and records a video of each under OUT. Uses the fixtures of render_screens.py.
    cd client && npm run build && npx vite preview --port 4173 --strictPort &
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/motion.py"""
import json, os, pathlib, re, shutil, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, fixtures, user

OUT = pathlib.Path(os.getenv("OUT", pathlib.Path(__file__).parents[2] / ".claude/plan/motion"))
WATCH = "window.lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.lt.push(Math.round(e.duration)))).observe({type: 'longtask', buffered: true});"
failed = []


def landing(p):
    p.goto(BASE); p.wait_for_selector(".land"); p.wait_for_timeout(2600)


def how_we_work(p):
    p.locator(".rules").scroll_into_view_if_needed(); p.wait_for_timeout(1500)
    if p.locator('.rules [data-rv="in"]').count() != 3: failed.append("how we work was not revealed")


def card_flip(p):
    p.goto(BASE + "#app/session?new=1&minutes=25&mode=both"); p.wait_for_selector(".cert"); p.wait_for_timeout(500)
    p.locator(".cert .rl button").first.click(); p.wait_for_selector(".answer"); p.wait_for_timeout(900)


def ticket_press(p):
    p.goto(BASE + "#app/today"); t = p.locator(".tk").first; t.wait_for(); p.wait_for_timeout(900)
    t.hover(); p.mouse.down(); p.wait_for_timeout(400); p.mouse.move(2, 2); p.mouse.up(); p.wait_for_timeout(300)


def progress(p):
    p.goto(BASE + "#app/progress"); p.wait_for_selector(".ring"); p.wait_for_timeout(1500)


def results(p):
    p.goto(BASE + "#app/test"); p.wait_for_selector(".ops")
    for _ in range(12):
        if not p.locator(".ops button.op, .ops label.op").count(): break
        p.locator(".ops button.op, .ops label.op").first.click(); p.locator(".cert .rl button").first.click()
        p.get_by_role("button", name=re.compile("continue|see my result", re.I)).last.click(); p.wait_for_timeout(450)
    p.wait_for_timeout(1200)
    body = p.inner_text("body").lower()
    if "paper complete" not in body or "5 marks" not in body: failed.append("the mock test did not show its counted result")


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width, height in ((1440, 900), (390, 844)):
        for name, play, signed in (("landing", landing, False), ("how-we-work", how_we_work, False), ("card-flip", card_flip, True),
                                   ("ticket-press", ticket_press, True), ("rings-and-heatmap", progress, True), ("test-result", results, True)):
            raw = OUT / "raw"
            c = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 500, record_video_dir=str(raw), record_video_size={"width": width, "height": height})
            if signed:
                c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','off');")
                c.route("**/api/**", fixtures)
                c.route("**/api/confidence", lambda r: r.fulfill(json={}))     # newer routes the shared fixtures do not hold
                c.route("**/api/mistakes", lambda r: r.fulfill(json=[{"topic": "Operating System", "mistakes": {"misread": 2}}]))
            else:
                c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
            c.route("**/socket.io/**", lambda r: r.abort()); c.add_init_script(WATCH)
            p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
            c.new_cdp_session(p).send("Emulation.setCPUThrottlingRate", {"rate": 4})
            if name == "how-we-work": landing(p)
            try:
                if name != "how-we-work": play(p)
                loading = p.evaluate("window.lt") if name != "how-we-work" else []
                if name == "how-we-work":
                    p.evaluate("window.lt.length = 0"); play(p); loading = p.evaluate("window.lt")
            except Exception as e:
                failed.append(f"{name} {width}: {str(e)[:420]}"); loading = []
            print(f"{width:>4} {name:<18} long tasks ms: {loading or 'none'}")
            if errors: failed.append(f"{name} {width}: page error {errors[0][:100]}")
            video = p.video; c.close(); video.save_as(str(OUT / f"{name}-{width}.webm")); shutil.rmtree(raw, ignore_errors=True)
    browser.close()
for f in failed: print("FAIL", f)
sys.exit(1 if failed else 0)
