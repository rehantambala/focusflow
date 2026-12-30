"""Browser check: a mock test survives a reload and is offered again as "Resume test".

Answers three questions, reloads on the third, and expects the offer, the same position and the answers kept, with no explanation shown. Then it discards a second draft, and checks that submit clears the draft.

    python3 tests/browser/resume.py          # ENGINE, BASE and CHROME as in render_screens.py
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
draft = lambda p: p.evaluate("JSON.parse(localStorage.getItem('ff.test') || 'null')")

def answer(p):
    p.locator(".op").nth(0).click(); p.get_by_role("button", name="Certain").first.click(); p.wait_for_timeout(200)
def move_on(p): p.get_by_role("button", name="Save and next").click(); p.wait_for_timeout(250)

with sync_playwright() as pw:
    b = rs.launch(pw); c = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Kolkata")
    posted = []
    c.add_init_script(f"if(!sessionStorage.getItem('ff.seeded')){{sessionStorage.setItem('ff.seeded','1');localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','off');}}")
    def api(route, req):
        if req.url.split("/api", 1)[1].split("?")[0] == "/test/submit" and req.method == "POST":
            posted.append(json.loads(req.post_data or "{}")); return route.fulfill(status=200, content_type="application/json", body=json.dumps({"source": "agents", "days": []}))
        return rs.fixtures(route, req)
    c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
    p = c.new_page(); p.goto(rs.BASE + "#app/test"); p.wait_for_timeout(600)
    answer(p); move_on(p); answer(p); move_on(p); answer(p)          # two passed, the third answered and still open
    d = draft(p); n = sum(x is not None for x in d["log"]) if d else 0
    check(d is not None and n == 3 and d["i"] == 2, f"three answers are kept as given, with the third not yet continued from (log {n}, position {d and d['i']})")
    check(d is not None and "elapsed" in d, "the time spent is kept")
    p.reload(); p.wait_for_timeout(700)
    check(p.get_by_role("button", name="Resume test").count() == 1, "after a reload, Resume test is offered")
    check(p.get_by_text("Question 3 of").count() > 0 and p.get_by_text("3 answers kept").count() > 0, "the offer says where the paper stopped")
    p.get_by_role("button", name="Resume test").click(); p.wait_for_timeout(500)
    check(p.get_by_text("Resumed where you stopped").count() > 0, "resuming says so")
    check(p.locator(".op[aria-pressed=true]").count() == 1 and p.get_by_role("button", name="Certain").get_attribute("aria-pressed") == "true" and "Correct" not in p.locator("main").inner_text(), "the third answer is there, and nothing says whether it is right")
    move_on(p); answer(p)
    d = draft(p); check(d is not None and sum(x is not None for x in d["log"]) == 4, "the paper carries on from the right question")
    p.reload(); p.wait_for_timeout(600); p.get_by_role("button", name="Discard it and start a new test").click(); p.wait_for_timeout(600)
    check(draft(p) is None or not any(draft(p)["log"]), "discarding removes the saved paper")
    check(p.locator(".op").count() > 0 and p.get_by_role("button", name="Resume test").count() == 0, "a new paper starts with no offer")
    answer(p); p.get_by_role("button", name="Submit the paper").click(); check(not posted and p.get_by_role("button", name="unanswered").count() == 1, "a paper with blanks is not sent at the first press")
    p.get_by_role("button", name="unanswered").click(); p.locator(".rv").first.wait_for(); sent = posted[0]["answers"]
    check([x["chosen"] for x in sent[1:]] == [-1] * (len(sent) - 1) and sum(t["total"] for t in posted[0]["topics"]) == 1, "a blank is sent as not attempted and counts for no topic")
    check(len(posted) == 1 and isinstance(posted[0].get("elapsed"), int), "the paper is submitted once, with the time spent")
    check(draft(p) is None, "a submitted paper leaves no draft")
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll resume checks passed")
sys.exit(1 if FAILED else 0)
