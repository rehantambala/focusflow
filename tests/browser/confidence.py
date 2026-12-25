"""Browser check: the confidence question can be skipped on a flashcard; a practice question needs it before Check.

A skipped card is posted to /review with certainty 0 and still shows its answer. A practice question stays locked until both steps are
done, and both can be changed until then.

    python3 tests/browser/confidence.py          # ENGINE, BASE and CHROME as in render_screens.py
"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)

with sync_playwright() as pw:
    b = rs.launch(pw); c = b.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Kolkata"); reviews = []
    c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','off');")
    def api(route, req):
        if req.url.split("/api", 1)[1].split("?")[0] == "/review" and req.method == "POST":
            reviews.append(json.loads(req.post_data or "{}")); return route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))
        return rs.fixtures(route, req)
    c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort())
    errors = []; p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(rs.BASE + "#app/session?new=1&minutes=25&mode=both"); p.wait_for_timeout(600)
    check(p.get_by_role("button", name="Skip this").count() == 1, "the confidence question offers a skip")
    p.get_by_role("button", name="Skip this").click(); p.wait_for_timeout(300)
    check(p.get_by_role("button", name="Good").count() > 0, "a skipped card goes on to the rating")
    p.get_by_role("button", name="Good").first.click(); p.wait_for_timeout(400)
    check(len(reviews) == 1 and reviews[0].get("certainty") == 0 and reviews[0].get("grade") == 2, f"the review is posted with certainty 0 ({reviews})")
    for _ in range(12):
        if p.locator(".op").count(): break
        if p.get_by_role("button", name="Guessing").count(): p.get_by_role("button", name="Guessing").first.click(); p.wait_for_timeout(250); p.get_by_role("button", name="Good").first.click(); p.wait_for_timeout(350)
        else: p.locator("button.tk").last.click(); p.wait_for_timeout(300)
    if p.locator(".op").count():
        sure = p.locator(".qs .op"); check(sure.first.is_disabled(), "how sure is closed at first"); p.keyboard.press("1"); check(p.locator(".vq-b").count() == 0, "a certainty key does nothing without an answer"); p.locator(".op").nth(0).click(); check(sure.first.is_enabled() and p.locator(".vq-b").count() == 0, "an answer alone is not marked")
        p.locator(".op").nth(1).click(); p.keyboard.press("1"); p.wait_for_timeout(300)
        check("You were guessing. The answer is A." in p.locator(".vq [aria-live]").text_content(), "the last answer chosen is the one marked")
        check(p.get_by_text("0 marks").count() > 0, "a wrong guess scores 0 marks")
    else: check(False, "a practice question was reached")
    check(not errors, f"no page errors ({errors[:1]})")
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll confidence checks passed")
sys.exit(1 if FAILED else 0)
