"""Today and Done in a real browser: the week in words, the ten-minute day in its order, finishing the day, and both pages at two widths in both themes.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/today.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, PLAN, check_answer, finished, fixtures, launch, user, week
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(answer=fixtures, width=1280, theme="off", route="today", still="reduce", clock=None):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion=still); c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}')"); sent, state = [], {"answer": answer}
        def api(r, q):
            if q.method != "GET": sent.append((q.method, q.url.split("/api")[1], json.loads(q.post_data or "{}")))
            return state["answer"](r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page()
        if clock: p.clock.install(); 
        p.goto(BASE + "#app/" + route); p.locator("main h1").wait_for(); return c, p, sent, state
    want = week(); c, p, sent, state = page(); p.locator(".wkx").wait_for(); n, r = want["studyDays"], want["restDays"]
    said = "No study day finished yet this week." if not n else f"{n} study day{'' if n == 1 else 's'} done."; check(p.locator(".wkx p").inner_text() == said + (" 1 rest day taken." if r else ""), f"the sentence is made from the counts: {p.locator('.wkx p').inner_text()}")
    words = {"done": "Done", "rest": "Rest", "today": "Today", "next": "Next"}; check([x.split("\n")[-1] for x in p.locator(".wkx li").all_inner_texts()] == [words[d["state"]] for d in want["days"]], "each day has its word"); check(p.locator(".wkx [aria-current=date]").count() == 1, "today is marked")
    state["answer"] = finished; p.get_by_role("button", name="Mark today complete").click(); p.locator("main h1", has_text="Done").wait_for(); check(sent[-1][:2] == ("PATCH", "/plan/day") and sent[-1][2]["action"] == "complete", "the day is completed through the plan")
    tiles = p.locator(".stats > div").all_inner_texts(); check(len(tiles) == 3 and "goal 55" in tiles[1] and "+8" in tiles[2], f"the tiles are real figures: {tiles}"); check("Today" not in p.locator(".wkx ol").inner_text() and p.locator(".wkx [aria-current=date]").get_attribute("data-state") == "done", "today is Done in the week")
    check("about 40 min" in p.locator("main .box").last.inner_text().lower(), "the next planned day is shown"); p.get_by_role("button", name="Close for today").click(); check(p.get_by_text("Closed for today.").is_visible() and p.get_by_role("link", name="Ten more minutes today").count() == 0, "closing leaves nothing more to do"); c.close()
    c, p, sent, _ = page(); p.evaluate("localStorage.setItem('ff.session','{\"kept\":1}')"); p.get_by_role("link", name="Ten-minute day").click(); p.locator(".q .ops").wait_for(); check(p.evaluate("location.hash").endswith("only=short") and "of 3" in p.locator(".q-k").inner_text(), "the ten-minute day opens")
    check_answer(p, 0); p.locator(".sd .tk").click(); p.locator(".sheet").wait_for(); check(True, "a mistake first, then a card"); p.get_by_role("button", name="Guessing").first.click(); p.get_by_role("button", name="Good").first.click(); p.locator(".q .ops").wait_for(); check_answer(p, 0); p.locator(".sd .tk").click(); p.locator(".lg").wait_for()
    posts = [x[1] for x in sent]; check(sum("/attempt" in x for x in posts) == 1, "the notebook hears of its question once"); body = next(x[2] for x in sent if x[1] == "/results"); check(isinstance(body["elapsed"], int) and 0 <= body["elapsed"] < 60, f"the time is sent: {body['elapsed']}"); check(p.get_by_role("link", name="Return to Today").count() == 1 and p.evaluate("localStorage.getItem('ff.session')") == '{"kept":1}', "it returns to Today, and another session is left alone"); c.close()
    # a page left open is not study: an hour on one question counts as five minutes
    c, p, sent, _ = page(route="session?new=1&only=short", clock=True); p.locator(".q .ops").wait_for(); p.clock.fast_forward(3600_000); check_answer(p, 0); p.clock.run_for(500); p.locator(".sd .tk").click(); p.clock.run_for(500)
    p.get_by_role("button", name="Guessing").first.click(); p.get_by_role("button", name="Good").first.click(); p.clock.run_for(500); p.locator(".q .ops").wait_for(); check_answer(p, 0); p.clock.run_for(500); p.locator(".sd .tk").click(); p.clock.run_for(500)
    p.locator(".lg").wait_for(); spent = next(x[2]["elapsed"] for x in sent if x[1] == "/results"); check(300 <= spent < 330, f"an hour away counts as five minutes: {spent}"); c.close()
    broken = lambda r, q: r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."}) if "/me/week" in q.url else fixtures(r, q); c, p, *_ = page(broken); check(p.locator("main h1").is_visible() and p.locator(".wkx").count() == 0, "without the week the day still shows"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            for name, answer in (("today", fixtures), ("done", finished)):
                c, p, *_ = page(answer, width, theme); p.locator(".wkx").wait_for(); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{name} {width} {theme}: no sideways scroll")
                check(p.evaluate("[...document.querySelectorAll('.wkx li')].every(e => e.scrollWidth <= e.clientWidth + 1)"), f"{name} {width} {theme}: every day fits its box"); check(p.locator(".wkx-d .slim").first.is_visible() == (width < 760), f"{name} {width} {theme}: a letter for each day on a phone"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
