"""Browser check of how the client treats a 409 ("this same submission is already being saved") from the server.

Drives the real built client through a whole practice session and a whole mock test, with the API answered from the fixtures of
render_screens.py except for the two submit routes, which answer 200, 409 or 500 as the case requires.
Expected: 200 and 409 look the same to the learner (no "could not be saved" warning; the 409 on a test goes to the plan);
500 shows the warning with a retry button.

    cd client && npm run build && cd dist && python3 -m http.server 4173 --bind 127.0.0.1 &
    python3 tests/browser/conflict.py          # BASE and CHROME as in render_screens.py
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

BASE = rs.BASE; CHROME = getattr(rs, "CHROME", None); FAILED = []
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)

def run(pw, status, route_name):
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"]) if CHROME and os.path.exists(CHROME) else pw.chromium.launch(args=["--no-sandbox"])
    c = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Kolkata"); calls = []
    c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','off');")
    def api(route, req):
        u = req.url.split("/api", 1)[1].split("?")[0]
        if u == route_name and req.method == "POST":
            calls.append(status); return route.fulfill(status=status, content_type="application/json", body=json.dumps({"error": "That submission is already being saved."} if status == 409 else {"error": "boom"} if status >= 400 else {"ok": True}))
        return rs.fixtures(route, req)
    c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
    p = c.new_page(); return b, c, p, calls

def session(p):
    p.goto(BASE + "#app/session?new=1&minutes=25&mode=both"); p.wait_for_timeout(500)
    p.get_by_role("button", name="Fairly sure").first.click(); p.get_by_role("button", name="I knew it").first.click(); p.get_by_role("button", name="Guessing").first.click(); p.get_by_role("button", name="I did not know it").first.click()
    p.get_by_role("button", name="Certain").first.click(); p.get_by_role("button", name="I did not know it").first.click(); p.wait_for_timeout(400)
    p.locator(".op").nth(1).click(); p.get_by_role("button", name="Certain").first.click()
    p.get_by_role("button", name="Save and continue").first.click() if p.get_by_role("button", name="Save and continue").count() else p.locator("button.tk").last.click()
    for _ in range(2):
        p.wait_for_timeout(300); p.locator(".op").nth(0).click(); p.get_by_role("button", name="Fairly sure").first.click(); p.wait_for_timeout(200); p.locator("button.tk").last.click()
    p.wait_for_timeout(800)

def mock_test(p):
    p.goto(BASE + "#app/test"); p.wait_for_timeout(500)
    for _ in range(14):
        if p.get_by_text("Update my plan").count() or not p.locator(".op").count(): break
        p.locator(".op").nth(0).click(); p.get_by_role("button", name="Certain").first.click(); p.wait_for_timeout(150); p.locator("button.tk").last.click(); p.wait_for_timeout(250)

with sync_playwright() as pw:
    for status, expect_warning in ((200, False), (409, False), (500, True)):
        b, c, p, calls = run(pw, status, "/results"); session(p)
        check(p.get_by_text("Session complete").count() > 0, f"/results {status}: the session reaches its end screen")
        check(len(calls) == 1, f"/results {status}: the results were posted once ({len(calls)})")
        shown = p.get_by_text("could not be saved").count() > 0
        check(shown == expect_warning, f"/results {status}: the 'could not be saved' warning is {'shown' if expect_warning else 'not shown'}")
        if expect_warning: check(p.get_by_role("button", name="Try again").count() + p.get_by_role("button", name="Retry").count() > 0, "/results 500: a retry button is offered")
        b.close()
    b, c, p, calls = run(pw, 409, "/test/submit"); mock_test(p)
    if p.get_by_text("Update my plan").count(): p.get_by_text("Update my plan").first.click(); p.wait_for_timeout(1200)
    check(len(calls) >= 1, "/test/submit 409: the test was submitted")
    check(p.evaluate("location.hash").startswith("#app/plan"), f"/test/submit 409: the learner is taken to the plan ({p.evaluate('location.hash')})")
    check(p.evaluate("Object.keys(localStorage).every(k => !/test/i.test(k) || k.startsWith('ff.user'))"), "/test/submit 409: the saved half-finished test is cleared")
    check(p.locator("[role=alert]").count() == 0, "/test/submit 409: no error screen")
    b.close()
print("\n%d check(s) failed." % len(FAILED) if FAILED else "\nAll checks passed."); sys.exit(1 if FAILED else 0)
