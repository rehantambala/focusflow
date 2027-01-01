"""Browser check: after a mock test the marks are shown at once, then what the Analyst found and the Planner ordered; when the exchange fails the marks and the plan made by the app stay, and the page says so.

    python3 tests/browser/explained.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/explained"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
SCORE = {"rule": "GATE", "marks": 4, "penalty": 1, "net": 3, "maxMarks": 10, "correct": 4, "wrong": 3, "unattempted": 3}
AGREED = {"found": [{"id": "k", "topic": "Kinetics", "reason": "1 of 4 answers was right."}], "order": [{"id": "k", "topic": "Kinetics", "date": "2027-01-04", "reason": "The first long day."}]}

with sync_playwright() as pw:
    b = rs.launch(pw)
    for name, theme, width, weak, replies in (("day", "off", 1440, True, [200]), ("evening-phone", "on", 390, True, [502, 200]), ("nothing weak", "off", 390, False, [])):
        c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata"); asked, waiting, left = [], [], list(replies)
        c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
        def api(route, req):
            path = req.url.split("/api", 1)[1].split("?")[0]
            if path == "/test/submit": return route.fulfill(status=200, content_type="application/json", body=json.dumps({"source": "planner", "days": [], "score": SCORE, "weakTopics": [{"topic": "Kinetics"}] if weak else []}))
            if path == "/plan/explain": asked.append(1); waiting.append(route); return
            return rs.fixtures(route, req)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page(); p.goto(rs.BASE + "#app/test"); p.locator(".op").first.click()
        p.get_by_role("button", name="Submit the paper").click(); p.get_by_role("button", name="unanswered").click(); p.locator(".rv").first.wait_for(); p.wait_for_timeout(300)
        shown = lambda: p.get_by_text("Earned").count() == 1 and p.get_by_role("link", name="Open my plan").count() >= 1
        if not weak:
            check(shown() and not asked and p.get_by_text("Worked out by the app").count() == 1, f"{name}: the marks are shown, no model is asked, and the page says that the app decided"); c.close(); continue
        check(shown() and p.get_by_text("are looking at your plan").count() == 1, f"{name}: the marks are shown while the agents work")
        for status in left:
            r = waiting.pop(0); r.fulfill(status=status, content_type="application/json", body=json.dumps(AGREED if status == 200 else {"error": "The Analyst and the Planner could not finish."})); p.wait_for_timeout(400)
            if status != 200:
                check(shown() and p.get_by_role("alert").count() == 1 and p.get_by_text("Worked out by the app").count() == 1 and p.get_by_text("The plan made by the app stands.").count() == 1, f"{name}: when it fails the marks and the plan stay, and the page says so"); p.screenshot(path=f"{OUT}/{name}-failed.png")
                p.get_by_role("alert").get_by_role("button", name="Try again").click(); p.wait_for_timeout(300)
        text = p.locator("main").inner_text(); check(shown() and all(w in text for w in ("1 of 4 answers was right.", "The first long day.", "Monday")) and text.index("Found by the Analyst") < text.index("Rescheduled by the Planner"), f"{name}: what the Analyst found, then what the Planner ordered")
        check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name}: nothing is wider than the page"); check(len(asked) == len(replies), f"{name}: asked once for each try")
        p.get_by_text("Who decided your plan").scroll_into_view_if_needed(); p.screenshot(path=f"{OUT}/{name}.png"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll explanation checks passed")
sys.exit(1 if FAILED else 0)
