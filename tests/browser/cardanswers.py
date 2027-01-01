"""A typed card answer in a real browser: what is sent, what the verdict says, the suggested grade, and what happens when it cannot be checked.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/cardanswers.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(width=1280, theme="off", reply=None):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); sent = []
        c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}');}}")
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method == "POST": sent.append((path, json.loads(q.post_data or "{}")))
            if reply and path.startswith("/cards/"): return r.fulfill(**reply)
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/session?new=1"); p.locator(".sheet-c").wait_for(); return c, p, sent
    ANSWER = "Mutual exclusion, hold and wait, no pre-emption, circular wait."
    for width in (390, 1440):
        for theme in ("off", "on"):
            c, p, sent = page(width, theme); p.get_by_label("Type my answer and check it").check(); p.get_by_text("10 checks by the model are left in this session.").wait_for()
            p.locator(".sure").nth(2).click(); check("Type your answer first" in p.locator(".sd").inner_text() and not sent, "an empty answer is not sent")
            p.locator("#mine").fill("Mutual exclusion 123"); check(not sent, "a number typed is not a choice of certainty"); p.locator(".sure").nth(2).click(); p.get_by_role("heading", name="Partly right").wait_for(); text = p.locator("main").inner_text()
            check(sent[0][0].startswith("/cards/d1/c0/check") and sent[0][1]["typed"] == "Mutual exclusion 123" and sent[0][1]["level"] == 3 and sent[0][1]["id"].endswith(":0"), f"what is sent: {sent[0]}")
            for words in (ANSWER, "Mutual exclusion 123", "What was missing: Hold and wait, and circular wait.", "Marked by the model.", "It is in your mistake book.", "You said you were certain."): check(words in text, f"shown: {words}")
            check(p.locator(".sure .tg").count() == 1 and "Hard" in p.locator(".sure", has=p.locator(".tg")).inner_text(), "Hard is suggested, in words"); check(p.evaluate("document.activeElement.textContent") == "Partly right", "the focus is on the verdict")
            check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"no sideways scroll at {width}"); p.get_by_role("button", name="Good").click(); p.get_by_text("9 checks by the model are left").wait_for()
            check(sent[-1][0] == "/review" and sent[-1][1]["grade"] == 2 and sent[-1][1]["id"] == sent[0][1]["id"], "the learner's own grade is sent for the same showing"); c.close()
    for reply, words in (({"status": 200, "json": {"verdict": None, "why": "allowance", "by": "you", "left": 0}}, "Today’s allowance for the study agents is used up, so you mark this yourself."), ({"status": 500, "json": {"error": "x"}}, "Your answer could not be checked just now, so you mark this yourself.")):
        c, p, sent = page(reply=reply); p.get_by_label("Type my answer and check it").check(); p.locator("#mine").fill("x"); p.locator(".sure").nth(0).click(); p.get_by_role("heading", name="How well did you recall it?").wait_for()
        check(words in p.locator(".sd").inner_text() and p.locator(".sure .tg").count() == 0 and ANSWER in p.locator("main").inner_text(), words); c.close()
    for height in (844, 620):  # a phone: the answer, and then the next question, lie below the menu bar
        c, p, sent = page(390); p.set_viewport_size({"width": 390, "height": height}); clear = lambda q: p.evaluate("q => { const r = document.querySelector(q).getBoundingClientRect(), n = document.querySelector('.nbar').getBoundingClientRect(); return r.top >= n.bottom - 1 && r.top < innerHeight; }", q)
        p.locator(".sure").nth(2).scroll_into_view_if_needed(); p.evaluate("scrollBy({ top: 200, behavior: 'instant' })"); p.locator(".sure").nth(2).click(); p.wait_for_timeout(200); check(clear(".sheet"), f"{height}: the answer is not under the menu bar"); p.evaluate("scrollTo({ top: 9999, behavior: 'instant' })"); p.locator(".sure").nth(2).click(); p.wait_for_timeout(300); check(clear("main h1"), f"{height}: the next question is not under the menu bar"); c.close()
    c, p, sent = page(); p.locator(".sure").nth(0).click(); p.get_by_text("You mark this yourself.").wait_for(); check(not sent, "a card that is not typed is not checked"); c.close(); b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
