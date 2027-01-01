"""A question reported as wrong, in a real browser: from a mock test's result, from a session, and from the mistake book, with its undoing.

    tests/browser/.venv/bin/python tests/browser/reporting.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/reporting"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
LEFT_OUT, BACK = "left out of your sessions", "The question is back"

with sync_playwright() as pw:
    b = rs.launch(pw)
    for width in (390, 768, 1440):
        for theme in ("off", "on"):
            name = f"{width}-{'evening' if theme == 'on' else 'day'}"; c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata"); out, sent, st = {}, [], {"down": False}
            c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
            def api(route, req):
                path = req.url.split("/api", 1)[1].split("?")[0]; j = lambda d, s=200: route.fulfill(status=s, content_type="application/json", body=json.dumps(d))
                if path == "/report":
                    if st["down"]: return j({"error": "Many reports were sent in the last hour. Try again later."}, 429)
                    x = json.loads(req.post_data); sent.append(x); out[f"r{x['i']}"] = x; return j({"reported": True, "id": f"r{x['i']}"})
                if path == "/reports": return j([{"id": k, "deck": x["deck"], "title": "Operating systems", "question": rs.MISTAKES[x["i"]]["question"], "reason": x["reason"], "at": rs.NOW.isoformat()} for k, x in out.items()])
                if path.startswith("/reports/"): out.pop(path.split("/")[2]); return j({"undone": True})
                if path == "/mistakes": return j(rs.notebook([m | {"deck": "d1", "i": i, "due": False} for i, m in enumerate(rs.MISTAKES[:2]) if f"r{i}" not in out]))
                return rs.fixtures(route, req)
            c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page()
            def shot(what): p.wait_for_timeout(900); check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name}: {what} is no wider than the page"); p.screenshot(path=f"{OUT}/{name}-{what}.png", full_page=True)
            wrong = lambda: p.get_by_role("button", name="This question is wrong").first
            # the result of a mock test
            p.goto(rs.BASE + "#app/test"); p.locator(".ops .op").first.click(); p.get_by_role("button", name="Submit the paper").click(); p.get_by_role("button", name="unanswered").click(); p.locator(".rv summary").first.click(); wrong().click(); four = p.get_by_role("group", name="What is wrong with it?").get_by_role("button")
            check(four.all_inner_texts() == ["Wrong answer", "Not in my notes", "Unclear", "Repeated"] and all(four.nth(k).bounding_box()["height"] >= 44 for k in range(4)), f"{name}: four reasons, each large enough to press"); shot("reasons")
            st["down"] = True; four.nth(0).click(); p.get_by_text("Many reports were sent").wait_for(); st["down"] = False; four.nth(0).click(); p.get_by_text(LEFT_OUT).wait_for(); check([x["reason"] for x in sent] == ["wrong"], f"{name}: a refused report can be sent again"); p.get_by_role("button", name="Undo the report").click(); p.get_by_text(BACK).wait_for(); check(not out and wrong().count() == 1, f"{name}: the report is undone from the result")
            # the mistake book
            p.goto(rs.BASE + "#app/notebook"); p.get_by_role("button", name="turn over").click(); wrong().click(); p.get_by_role("button", name="Not in my notes").click(); p.locator(".rq-t").wait_for(); check(LEFT_OUT in p.locator(".rq-t").inner_text() and p.evaluate("document.activeElement.className") == "rq-t", f"{name}: what happened is said, and has the focus")
            p.get_by_text("Questions you reported").wait_for(); check(sent[-1] == {"deck": "d1", "i": 0, "reason": "not-in-notes"} and p.locator(".bk h2").inner_text() == rs.MISTAKES[1]["question"] and p.get_by_role("button", name="All 1").count() == 1, f"{name}: the question has left the book and its counts"); shot("book")
            p.get_by_role("button", name="turn over").click(); wrong().click(); p.get_by_role("button", name="Repeated").click(); p.get_by_text("No mistakes yet").wait_for(); check(p.locator(".rq-l li").count() == 2, f"{name}: an empty book still offers the way back"); check(p.evaluate("(() => { const a = document.querySelector('.rq-t').getBoundingClientRect(), b = document.querySelector('.nbar').getBoundingClientRect(), l = document.querySelector('.rq-l li b').getBoundingClientRect(); return a.height > 0 && l.left >= 12 && document.querySelector('.rq-t').firstChild.nodeType === 3 && parseFloat(getComputedStyle(document.querySelector('.rq-t')).paddingTop) >= b.height; })()"), f"{name}: the message is clear of the bar and the list of the edge"); shot("empty")
            p.locator(".rq-l li .lk").first.click(); p.get_by_text(BACK).wait_for(); p.locator(".bk").wait_for(); check(p.locator(".rq-l li").count() == 1, f"{name}: undone from the book"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll reporting checks passed")
sys.exit(1 if FAILED else 0)
