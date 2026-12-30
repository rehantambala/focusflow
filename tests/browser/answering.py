"""Answering and the result in a real browser: the keys, what is posted and when, what a failure says, and both pages at two widths in both themes.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/answering.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, MISTAKES, PRACTICE, check_answer, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(width=1280, theme="off", down=()):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce")
        c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}');{PRACTICE}}}"); sent, broken = [], set(down)
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method == "POST": sent.append((path, json.loads(q.post_data or "{}")))
            return r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."}) if path in broken and q.method == "POST" else fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/session"); p.locator(".ops .op").first.wait_for(); return c, p, sent, broken
    pressed = lambda p: [i for i in range(4) if p.locator(".ops .op").nth(i).get_attribute("aria-pressed") == "true"]
    c, p, sent, _ = page(); p.keyboard.press("2"); check(not p.locator(".sd [aria-live] h2").count(), "2 does nothing before an answer")
    p.keyboard.press("Control+b"); p.keyboard.press("Shift+B"); check(pressed(p) == [], "a key with a modifier is ignored")
    p.keyboard.press("d"); p.keyboard.press("b"); check(pressed(p) == [1], "A to D choose, and the choice can change"); p.keyboard.press("Enter"); check(p.locator(".q .ops").count() == 1 and not p.locator(".sd [aria-live] h2").count(), "Enter does not pass over a question")
    check(p.locator(".sd [aria-live=polite]").inner_text() == "" and "rotates" not in p.locator("main").inner_text(), "nothing of the answer is on the page yet"); check(p.locator(".kb").is_visible(), "the key hint is on the desktop")
    p.keyboard.press("3"); p.locator(".sd-s", has_text="Saved to").wait_for(); check([x[0] for x in sent] == ["/answers", "/mistakes"], f"the answer, then the notebook, at once: {[x[0] for x in sent]}")
    check(sent[0][1]["chosen"] == 1 and sent[0][1]["level"] == 3 and list(sent[1][1]) == ["questionId"], "no cause is sent with it"); check("It comes back tomorrow." in p.locator(".sd-s").inner_text(), "the date is the one the server gave")
    p.keyboard.press("a"); check(pressed(p) == [1], "a marked answer cannot be changed")
    p.get_by_role("button", name="I forgot the formula").click(); p.wait_for_timeout(100); check(sent[-1][0] == "/mistakes" and sent[-1][1].get("cause") == "formula", "the cause follows")
    note = p.get_by_label("In one line, why was it wrong? (optional)"); note.fill("x" * 250); check(len(note.input_value()) == 200, "the note stops at 200"); note.fill(""); note.type("bad 123 a"); check(p.locator(".sd [aria-live] h2").count() == 1 and note.input_value() == "bad 123 a", "keys typed in the note are text")
    p.keyboard.press("Enter"); p.wait_for_timeout(100); check(sent[-1][1].get("note") == "bad 123 a" and "cause" not in sent[-1][1] and p.locator(".sd [aria-live] h2").count() == 1, "Enter in the note keeps it and stays"); p.locator("body").evaluate("() => document.activeElement.blur()")
    p.keyboard.press("Enter"); p.wait_for_timeout(150); check("Question 2 of 3" in p.locator(".q-k").text_content() and p.evaluate("document.activeElement.matches('.q h1')"), "Enter goes to the next question, and the focus is on it")
    before = len(sent); check_answer(p, 0); p.wait_for_timeout(100); check([x[0] for x in sent[before:]] == ["/answers"] and p.locator(".sd .chp").count() == 0, "a right answer adds nothing to the notebook"); p.keyboard.press("Enter"); p.wait_for_timeout(100); check_answer(p, 0); p.keyboard.press("Enter"); p.locator(".nl").wait_for()
    p.get_by_text("now in your mistake book").wait_for(); text = p.locator("main").inner_text(); check("It cost 6 marks. Without it you would have 4." in text and "1 wrong answer is now in your mistake book." in text, "the result counts the cost and the notebook")
    check(p.locator(".lg li").all_inner_texts()[0].replace("\n", " ").lower() == "q1 −6 certain, wrong", "a tile says what its colour says"); posted = [x for x in sent if x[0] == "/results"]; check(len(posted) == 1 and posted[0][1]["answers"][0]["errorType"] == "formula", "the session is posted once, with the tag"); c.close()
    # the notebook cannot be reached during the session: it says so, and the cause is sent after the session is stored
    c, p, sent, broken = page(down=("/answers", "/mistakes")); p.keyboard.press("b"); p.keyboard.press("1"); p.get_by_text("is not in your mistake book yet").wait_for(); p.get_by_role("button", name="A careless slip").click(); p.wait_for_timeout(100); broken.clear()
    p.get_by_role("button", name="Next question").click(); check_answer(p, 0); p.get_by_role("button", name="Next question").click(); check_answer(p, 0); p.get_by_role("button", name="Finish session").click(); p.locator(".nl").wait_for(); p.wait_for_timeout(150)
    after = [x for x in sent[[x[0] for x in sent].index("/results"):] if x[0] == "/mistakes"]; check(len(after) == 1 and after[0][1].get("cause") == "careless", f"the cause is sent late, once: {after}"); c.close()
    c, p, sent, _ = page(down=("/results",)); [(check_answer(p, 1), p.locator(".sd .tk").click()) for _ in range(3)]; p.get_by_role("alert").wait_for(); check("now in your mistake book" not in p.locator("main").inner_text(), "nothing is said of the notebook while the session is not stored"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            c, p, *_ = page(width, theme); wide = lambda: p.evaluate("document.documentElement.scrollWidth > innerWidth"); check(not wide(), f"question {width} {theme}: no sideways scroll"); check(p.locator(".kb").is_visible() == (width > 820), f"hint {width}")
            for _ in range(3): check_answer(p, 1); check(not wide(), f"verdict {width} {theme}: no sideways scroll"); p.locator(".sd .tk").click()
            p.locator(".lg").wait_for(); check(not wide(), f"result {width} {theme}: no sideways scroll"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
