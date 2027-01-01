"""Pictures of Plan, Today, Learn and the result of a mock test, at 1440 and 390 px in both themes, with what the brief asks of each.

    python3 tests/browser/brief.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import datetime as dt, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/brief"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
day = lambda n: rs.iso(rs.T + dt.timedelta(days=n))
AGREED = {"found": [{"id": "deadlocks", "topic": "Deadlocks", "reason": "4 of 12 answers were right."}, {"id": "memory", "topic": "Memory management", "reason": "3 of 8 answers were right."}], "order": [{"id": "deadlocks", "topic": "Deadlocks", "date": day(0), "reason": "The weakest topic comes first."}, {"id": "memory", "topic": "Memory management", "date": day(1), "reason": "It needs a day of its own."}]}
DAYS = json.loads(json.dumps(rs.PLAN["days"]))
for o, d in zip(AGREED["order"], DAYS): d["tasks"][0].update(topic=o["topic"], reason=o["reason"], by="planner"); d["tasks"][1]["topic"] = "Process scheduling"
PLAN = {"source": "planner", "weakTopics": [{"topic": "Deadlocks", "attempts": 12, "correct": 4, "accuracy": .33}, {"topic": "Memory management", "attempts": 8, "correct": 3, "accuracy": .38}], "days": DAYS, "agents": AGREED, "missedOn": day(0), "builtOn": day(0)}
SCORE = {"rule": "GATE", "marks": 4, "penalty": 1, "net": 3, "maxMarks": 10, "correct": 4, "wrong": 3, "unattempted": 3}
TREE = [{"title": "Process scheduling", "children": [{"title": "Time quantum", "children": []}, {"title": "Context switch cost", "children": [{"title": "Saved registers", "children": []}, {"title": "Cache effects after a switch", "children": []}]}]}, {"title": "Deadlocks", "children": [{"title": "Four necessary conditions", "children": []}, {"title": "Resource allocation graph", "children": []}]}, {"title": "Memory management", "children": [{"title": "Paging", "children": []}]}]
DECKS = [{**rs.DECKS[0], "tree": TREE}, *rs.DECKS[1:]]
MISSED = "A day was missed or not marked complete, so the plan was made again from today."

with sync_playwright() as pw:
    b = rs.launch(pw)
    for theme in ("off", "on"):
        for width, height in ((1440, 900), (390, 844)):
            at = f"{'evening' if theme == 'on' else 'day'}-{width}"; c = b.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); errors, seen = [], ""
            c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
            given = {"/plan": PLAN, "/decks": DECKS, "/today": {"day": DAYS[0], "due": [], "source": "planner", "feasibility": None, "chosen": rs.CHOSEN, "missed": True}, "/test/submit": {**PLAN, "score": SCORE}, "/plan/explain": AGREED}
            def api(route, req):
                path = req.url.split("/api", 1)[1].split("?")[0]
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(given[path])) if path in given else rs.fixtures(route, req)
            c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
            for name in ("plan", "today", "learn", "result"):
                p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e))); p.goto(rs.BASE + "#app/" + ("test" if name == "result" else name)); p.locator("main h1").first.wait_for(); p.wait_for_timeout(500)
                if name == "learn": p.locator(".map").wait_for()
                if name == "result": p.locator(".op").first.click(); p.get_by_role("button", name="Submit the paper").click(); p.get_by_role("button", name="unanswered").click(); p.get_by_text("Rescheduled by the Planner").first.wait_for()
                text = p.locator("main").inner_text(); once = text.count(MISSED); seen += text
                check({"plan": once == 1 and "Found by the Analyst" in text and "Rescheduled by the Planner" in text, "today": once == 1, "learn": "Four necessary conditions" in text and "Saved registers" in text, "result": "Found by the Analyst" in text and "The weakest topic comes first." in text}[name], f"{at} {name}: shows what the brief asks for")
                check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{at} {name}: nothing is wider than the page"); p.evaluate("scrollTo(0,0)"); p.wait_for_timeout(200); p.screenshot(path=f"{OUT}/{name}-{at}.png", full_page=True); p.close()
            check("NaN" not in seen and "undefined" not in seen, f"{at}: every figure is there"); check(not errors, f"{at}: no script error {errors[:1]}"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll checks of the four screens passed")
sys.exit(1 if FAILED else 0)
