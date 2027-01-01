"""The time of a mock test in a real browser, on a clock the test moves: the warning, a reload, a changed device clock, the end, a late paper, and an exam with no known duration.

    tests/browser/.venv/bin/python tests/browser/papertimer.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import datetime, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/papertimer"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
NOW = datetime.datetime(2026, 12, 24, 11, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
SCORE = {"net": 2, "maxMarks": 10, "marks": 2, "penalty": 0, "correct": 1, "wrong": 0, "unattempted": 9}

def run(b, width, theme, minutes=28, left=310, submit=lambda n: (200, {})):
    c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata"); st = {"left": left, "starts": [], "kept": [], "sent": []}
    c.add_init_script(f"if(!sessionStorage.seeded){{sessionStorage.seeded='1';localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');}}")
    def api(route, req):
        path = req.url.split("/api", 1)[1].split("?")[0]; j = lambda d, s=200: route.fulfill(status=s, content_type="application/json", body=json.dumps(d)); body = lambda: json.loads(req.post_data or "{}")
        if path == "/test/start": st["starts"].append(body()); return j({"attempt": "x", "minutes": minutes, "left": st["left"], "questions": rs.PAPER})
        if path == "/test/answers": st["kept"].append(body()); return j({"left": st["left"]})
        if path == "/test/submit":
            st["sent"].append(body()); status, more = submit(len(st["sent"])); return j({"days": [], "score": SCORE, "weakTopics": [], **more} if status == 200 else {"error": "The test could not be saved or the plan could not be rebuilt. Try again."}, status)
        return rs.fixtures(route, req)
    c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.clock.install(time=NOW); p.goto(rs.BASE + "#app/test"); p.locator(".ops .op").first.wait_for(); return c, p, st
WARNING = "Five minutes are left"
def seconds(p): m, s = p.locator(".clock").inner_text().split(":"); return int(m) * 60 + int(s)
def shot(p, name): p.clock.run_for(1500); p.wait_for_timeout(300); check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name}: no wider than the page"); p.screenshot(path=f"{OUT}/{name}.png", full_page=True)

with sync_playwright() as pw:
    b = rs.launch(pw)
    for width in (390, 768, 1440):
        for theme in ("off", "on"):
            name = f"{width}-{'evening' if theme == 'on' else 'day'}"; c, p, st = run(b, width, theme)
            check(290 <= seconds(p) <= 310 and p.get_by_role("timer", name="Time left").count() == 1, f"{name}: the time left is shown"); check(len(st["starts"]) == 1 and st["starts"][0].get("choose") is True and "questions" not in st["starts"][0], f"{name}: the paper is begun once, and the server chooses its questions")
            p.locator(".ops .op").first.click(); p.clock.run_for(2000); p.wait_for_timeout(150); check(st["kept"] and st["kept"][-1]["answers"][0]["chosen"] == 0 and st["kept"][-1]["answers"][1]["chosen"] == -1, f"{name}: an answer is kept by the server as it is given")
            p.clock.run_for(12_000); w = p.get_by_role("status").filter(has_text=WARNING); check(w.count() == 1, f"{name}: one polite warning at five minutes"); shot(p, f"{name}-paper")
            c.close()
            c, p, st = run(b, width, theme, minutes=None, left=None); check(p.get_by_text("This paper has no timer").count() == 1 and p.get_by_role("timer").count() == 0, f"{name}: an exam with no known duration says so"); shot(p, f"{name}-untimed"); c.close()
            c, p, st = run(b, width, theme, left=20, submit=lambda n: (502, {}) if n == 1 else (200, {"late": []})); p.locator(".ops .op").first.click(); p.clock.run_for(22_000); p.get_by_text("The time has ended").wait_for(); p.get_by_role("button", name="Submit the paper").wait_for(); check(p.locator(".op").count() == 0, f"{name}: nothing can be answered after the end"); shot(p, f"{name}-ended")
            p.get_by_role("button", name="Submit the paper").click(); p.get_by_text("Only the answers that reached us in time are marked").wait_for(); check(p.locator(".rv summary").filter(has_text="Not attempted").count() == p.locator(".rv").count(), f"{name}: a late paper shows the answers that were marked"); shot(p, f"{name}-late"); c.close()
    c, p, st = run(b, 1440, "off"); p.locator(".ops .op").first.click(); p.clock.run_for(15_000); st["left"] = 280; p.reload(); offer = p.get_by_role("button", name="Resume test"); offer.wait_for(); check(p.get_by_text("goes on while you are away").count() == 1, "the offer says that the time goes on")
    offer.click(); p.locator(".clock").wait_for(); check(270 <= seconds(p) <= 280, f"after a reload the time is the server's: {seconds(p)}"); check(st["starts"][-1]["attempt"] == st["starts"][0]["attempt"], "it is the same paper")
    n = len(st["starts"]); p.clock.set_system_time(NOW - datetime.timedelta(hours=3)); p.clock.run_for(3000); p.wait_for_timeout(200); check(len(st["starts"]) > n and seconds(p) <= 280, "a device clock set back adds no time, and the server is asked again")
    p.clock.run_for(290_000); p.locator(".rv").first.wait_for(); check(len(st["sent"]) == 1 and [x["chosen"] for x in st["sent"][0]["answers"]][:2] == [0, -1], "at zero the paper is sent once, with what was answered"); check(p.get_by_text("submitted with what you had answered").count() == 1, "the result says why"); check(p.evaluate("localStorage.getItem('ff.test')") is None, "no draft is left"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll paper timer checks passed")
sys.exit(1 if FAILED else 0)
