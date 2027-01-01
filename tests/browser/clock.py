"""Today on a fixed clock, in the browser: 01:45 IST (late), 09:00 (normal), 19:00 on the exam eve, and the change at rollover.

The API is answered from fixtures; the browser's own zone is UTC, the learner's is Asia/Kolkata, as in the reported fault.
Checks the words shown, sideways overflow, touch targets, axe (if AXE_JS is set) at 320, 390 and 1440 px in day and evening colours,
and that the screen changes by itself when the clock passes 04:00 and when the tab is shown again.

    BASE=http://127.0.0.1:4173/ tests/browser/.venv/bin/python tests/browser/clock.py
"""
import json, os, sys, datetime as dt
from playwright.sync_api import sync_playwright
BASE = os.getenv("BASE", "http://127.0.0.1:4173/"); OUT = os.getenv("OUT", "tests/browser/shots/clock"); os.makedirs(OUT, exist_ok=True)
AXE = open(os.getenv("AXE_JS")).read() if os.getenv("AXE_JS") and os.path.exists(os.getenv("AXE_JS")) else ""
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
at = lambda h, m: dt.datetime(2026, 12, 13, h, m, tzinfo=IST)
USER = lambda exam: {"name": "QA", "email": "qa-clock@example.com", "exam": "GATE", "language": "English", "examDate": exam, "timezone": "Asia/Kolkata", "rolloverHour": 4, "stopHour": 21}
DAY = {"date": "2026-12-13", "minutes": 40, "tasks": [{"topic": "Deadlocks", "kind": "cards", "minutes": 40, "reason": "Alternated with the topic before it."}]}
def fixtures(route, req):
    u = req.url.split("/api", 1)[1].split("?")[0]; j = lambda d: route.fulfill(status=200, content_type="application/json", body=json.dumps(d))
    if u == "/today": return j({"day": DAY, "due": [], "source": "planner", "feasibility": None})
    if u == "/session": return j({"recall": [{"deck": "d", "id": "c", "q": "What is a deadlock?", "topic": "Deadlocks"}], "mixed": [], "minutes": 25, "dueCount": 1, "returning": 1})
    if u == "/plan": return j({"source": "planner", "days": [DAY]})
    if u == "/me/week": return j({"days": [{"date": f"2026-12-{7 + i:02d}", "state": "today" if i == 6 else "none", "isToday": i == 6, "minutes": 0, "tasks": 0} for i in range(7)], "studyDays": 0, "restDays": 0, "restDay": "none", "goalMinutes": 55, "lastQuiz": None})
    if u == "/mistakes": return j({"counts": {"total": 0, "open": 0, "due": 0, "clearedThisWeek": 0, "byCause": {}}, "items": []})
    if u == "/progress": return j([])
    return j({})

issues = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def page(w, exam, when, evening="off"):
        c = b.new_context(viewport={"width": w, "height": 900}, timezone_id="UTC", has_touch=w < 500)
        c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(USER(exam)))});localStorage.setItem('ff.evening','{evening}')")
        c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page(); p.clock.install(time=when); p.goto(BASE + "#app/today"); p.wait_for_timeout(1400); return c, p
    def check(p, name, want, absent=()):
        body = p.inner_text("main").lower()
        for w in want:
            if w.lower() not in body: issues.append(f"{name}: missing {w!r}")
        for a in absent:
            if a.lower() in body: issues.append(f"{name}: should not show {a!r}")
        over = p.evaluate("document.documentElement.scrollWidth - innerWidth")
        if over > 1: issues.append(f"{name}: sideways overflow {over}px")
        small = p.evaluate("""() => [...document.querySelectorAll('main a, main button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map(e => e.textContent.trim().slice(0, 30))""")
        if small: issues.append(f"{name}: targets under 44px {small}")
        if AXE:
            v = p.evaluate("async s => { (0, eval)(s); const a = await axe.run(document, { runOnly: ['wcag2aa', 'wcag21aa'] }); return a.violations.map(v => v.id) }", AXE)
            if v: issues.append(f"{name}: axe {v}")
        p.screenshot(path=f"{OUT}/{name}.png", full_page=True)
    for w in (320, 390, 1440):
        for ev in ("off", "on"):
            tag = f"{w}-{'evening' if ev == 'on' else 'day'}"
            for exam in ("2026-12-13", "2026-12-14"):
                c, p = page(w, exam, at(1, 45), ev)
                check(p, f"late-{exam[-2:]}-{tag}", ["It is late", "between 21:00 and 04:00", "Open Settings"], ["One book", "Deadlocks"]); c.close()
            c, p = page(w, "2026-12-14", at(19, 0), ev); check(p, f"eve-{tag}", ["One book tonight", "Your mistake book has nothing open", "Then set these out"], ["Deadlocks", "It is late"]); c.close()
            c, p = page(w, "2026-12-20", at(9, 0), ev); check(p, f"normal-{tag}", ["7 days remain", "Deadlocks"], ["It is late"]); c.close()
    # The screen changes by itself at rollover, and on returning to the tab.
    c, p = page(1440, "2026-12-20", at(3, 58))
    if "it is late" not in p.inner_text("main").lower(): issues.append("rollover: 03:58 should be late")
    p.clock.run_for(3 * 60_000); p.wait_for_timeout(500)
    if "deadlocks" not in p.inner_text("main").lower(): issues.append("rollover: 04:01 did not show the new day by itself")
    p.clock.pause_at(at(21, 5)); p.evaluate("dispatchEvent(new Event('focus'))"); p.clock.resume(); p.wait_for_timeout(500)
    if "it is late" not in p.inner_text("main").lower(): issues.append("focus: 21:05 did not show the stop screen on returning to the tab")
    c.close(); b.close()
print("\n".join(issues) or "clock: all checks passed"); sys.exit(1 if issues else 0)
