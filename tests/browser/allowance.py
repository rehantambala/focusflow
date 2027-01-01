"""Materials with the day's allowance used up: the counter, a paused upload, and no "Try again" before the reset.

The API is answered from fixtures. Checks the words shown, overflow and touch targets at 320, 390 and 1440 px in day and evening colours.

    BASE=http://127.0.0.1:4173/ tests/browser/.venv/bin/python tests/browser/allowance.py
"""
import json, os, sys, datetime as dt
from playwright.sync_api import sync_playwright
BASE = os.getenv("BASE", "http://127.0.0.1:4173/"); OUT = os.getenv("OUT", "tests/browser/shots/allowance"); os.makedirs(OUT, exist_ok=True)
AXE = open(os.getenv("AXE_JS")).read() if os.getenv("AXE_JS") and os.path.exists(os.getenv("AXE_JS")) else ""
NOW = dt.datetime(2026, 12, 13, 10, 0, tzinfo=dt.timezone.utc)
USER = {"name": "QA", "email": "qa-allow@example.com", "exam": "GATE", "language": "English", "examDate": "2027-02-01", "timezone": "Asia/Kolkata"}
def decks(until):
    return [{"_id": "p1", "title": "Thermodynamics notes.pdf", "status": "paused", "pausedUntil": until, "ext": "pdf"},
            {"_id": "r1", "title": "Pasted text", "status": "ready", "cards": [{}] * 12, "mcqs": [{}] * 6, "coverage": {"covered": 24000, "total": 24784}}]
def run(until, name, want, absent, w, evening):
    issues = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(); c = b.new_context(viewport={"width": w, "height": 900}, timezone_id="UTC", has_touch=w < 500)
        c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(USER))});localStorage.setItem('ff.evening','{evening}')")
        def fx(route, req):
            u = req.url.split("/api", 1)[1].split("?")[0]
            body = {"/decks": decks(until), "/allowance": {"left": 0, "total": 60, "resetAt": "2026-12-13T18:30:00Z"}}.get(u, {})
            route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
        c.route("**/api/**", fx); c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page(); p.clock.install(time=NOW); p.goto(BASE + "#app/materials"); p.wait_for_timeout(1400)
        text = p.inner_text("main").lower()
        issues += [f"{name}: missing {x!r}" for x in want if x.lower() not in text] + [f"{name}: shows {x!r}" for x in absent if x.lower() in text]
        if p.evaluate("document.documentElement.scrollWidth - innerWidth") > 1: issues.append(f"{name}: sideways overflow")
        small = p.evaluate("() => [...document.querySelectorAll('main a, main button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 44 && !e.disabled; }).map(e => e.textContent.trim().slice(0, 30))")
        if small: issues.append(f"{name}: targets under 44px {small}")
        if AXE:
            v = p.evaluate("async s => { (0, eval)(s); const a = await axe.run(document, { runOnly: ['wcag2aa', 'wcag21aa'] }); return a.violations.map(v => v.id) }", AXE)
            if v: issues.append(f"{name}: axe {v}")
        p.screenshot(path=f"{OUT}/{name}.png", full_page=True); b.close()
    return issues
issues = []
for w in (320, 390, 1440):
    for ev in ("off", "on"):
        tag = f"{w}-{'evening' if ev == 'on' else 'day'}"
        issues += run("2026-12-13T18:30:00Z", f"paused-{tag}", ["AI allowance left today: 0 of 60", "Paused: today's allowance for the study agents is used up. This file will be retried after it resets.", "Resets at 00:00 on 14 December", "under an earlier limit"],
                      ["Try again", "Remove it and try a smaller", "Split the file"], w, ev)
issues += run("2026-12-13T09:00:00Z", "paused-after-reset", ["Try again", "The reset has passed"], ["Remove it and try a smaller"], 1440, "off")
print("\n".join(issues) or "allowance: all checks passed"); sys.exit(1 if issues else 0)
