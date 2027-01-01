"""The practice choices and the red sheet in a real browser: the answer is not on the page before the sheet is lifted, the keys, the ratings and the date, and what is sent.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/redsheet.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, SESSION, fixtures, launch, notebook, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
ANSWER = SESSION["recall"][0]["a"][:20]
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, width=1280, theme="off", still=True, answers={}, fail=0):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce" if still else "no-preference")
        c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}')"); sent, left = [], [fail]
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method == "POST":
                sent.append((path, json.loads(q.post_data or "{}")))
                if left[0]: left[0] -= 1; return r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."})
            return r.fulfill(json=answers[path]) if path in answers else fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/" + route); p.locator("main h1").wait_for(); return c, p, sent
    c, p, _ = page("practice"); p.locator(".rw").nth(5).wait_for(); rows = [x.get_attribute("href") for x in p.locator("a.rw").all()]; check(rows[1:] == ["#app/session?mode=recall&minutes=25", "#app/session?mode=mixed&minutes=25", "#app/test", "#app/red-sheet", "#app/session?only=mistakes"], f"each goes where it says: {rows}")
    check("3 open" in p.locator(".rw").nth(5).inner_text(), "the open mistakes are counted"); c.close()
    c, p, _ = page("practice", answers={"/session": {"recall": [], "mixed": [], "dueCount": 0}, "/mistakes": notebook([]), "/today": {"day": None, "due": [], "chosen": None}}); check(p.locator("a.rw").count() == 1 and p.locator(".rw[data-off]").count() == 4, "an empty choice is not a link"); c.close()
    c, p, sent = page("red-sheet"); body = lambda: p.evaluate("document.documentElement.outerHTML"); check(ANSWER not in body(), "the answer is nowhere on the page before the lift"); check(p.locator(".rs .chp").count() == 0, "nor are the ratings")
    field = p.get_by_label("Say it aloud or write it first (optional)"); field.type("a b"); check(field.input_value() == "a b" and p.locator(".rs[data-open]").count() == 0, "Space in the box is a space"); p.evaluate("document.activeElement.blur()")
    p.keyboard.press("Control+Space"); check(p.locator(".rs[data-open]").count() == 0, "a modifier is ignored"); p.keyboard.press("Space"); check(ANSWER in p.locator(".sheet-a").inner_text() and p.evaluate("document.activeElement.textContent") == "Missed it", "Space lifts it, and the focus is on the first rating")
    check(p.evaluate("getComputedStyle(document.querySelector('.sheet-c')).visibility") == "hidden" and p.evaluate("document.getAnimations().length") == 0, "with motion reduced the answer is there at once")
    p.keyboard.press("Enter"); p.locator(".rs-fb", has_text="Back tomorrow, ").wait_for(); check(sent == [("/review", {"deck": "d1", "card": "c0", "grade": 0, "certainty": 0, "id": sent[0][1]["id"]})], f"Missed it is Again, and nothing typed is sent: {sent}")
    check(p.evaluate("document.activeElement.textContent").startswith("Next card"), "the focus is on the next step"); p.get_by_role("button", name="Knew it").dispatch_event("click"); check(len(sent) == 1, "a card is rated once"); p.keyboard.press("Enter")
    check("Card 2 of 3" in p.locator(".rs").text_content() and ANSWER not in body() and p.locator(".rs-fb").inner_text() == "", "the next card starts covered"); p.get_by_role("button", name="Lift the sheet").click(); p.get_by_role("button", name="Nearly").click(); p.get_by_role("button", name="Next card").click()
    p.keyboard.press("Space"); p.get_by_role("button", name="Knew it").click(); p.get_by_text("Back in 9 days, on ").wait_for(); p.get_by_role("button", name="Finish").click(); check([x[1]["grade"] for x in sent if "grade" in x[1]] == [0, 1, 2], "the ratings are Again, Hard and Good"); check(p.locator(".stats dd").all_inner_texts() == ["1", "1", "1"] and p.get_by_role("button", name="Review more due cards").is_visible(), "the end counts them, and offers the rest"); c.close()
    c, p, sent = page("red-sheet", fail=1); p.keyboard.press("Space"); p.get_by_role("button", name="Nearly").click(); p.get_by_role("alert").wait_for(); p.get_by_role("button", name="Try again").click(); p.locator(".rs-fb", has_text="Back in 2 days").wait_for(); check(sent[0] == sent[1], "a second try is the same review"); c.close()
    c, p, _ = page("red-sheet", answers={"/session": {"recall": [], "mixed": [], "dueCount": 0}}); check(p.get_by_text("Nothing due").is_visible() and p.get_by_role("link", name="Choose practice").is_visible(), "an empty queue says so"); c.close()
    c, p, _ = page("red-sheet", still=False); p.wait_for_timeout(900); p.keyboard.press("Space"); moves = p.evaluate("document.querySelector('.sheet-c').getAnimations().map(a => a.transitionProperty).sort()"); check(moves == ["translate", "visibility"], f"the film leaves by one movement: {moves}"); c.close()
    c, p, _ = page("red-sheet"); at = p.locator(".sheet-c").bounding_box(); x, y = at["x"] + 60, at["y"] + at["height"] - 20; p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x, y - 40, steps=4); check(p.locator(".rs[data-open]").count() == 0, "a short drag does not lift it"); p.mouse.move(x, y - 130, steps=6); check(p.locator(".rs[data-open]").count() == 1, "a drag upwards lifts it"); p.mouse.up(); c.close()
    c, p, _ = page("session?new=1&mode=recall"); body = lambda: p.evaluate("document.documentElement.outerHTML"); check(ANSWER not in body(), "a card of a session hides its answer as well"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            c, p, _ = page("red-sheet", width, theme); wide = lambda: p.evaluate("document.documentElement.scrollWidth > innerWidth"); check(not wide(), f"covered {width} {theme}"); p.keyboard.press("Space"); check(not wide(), f"lifted {width} {theme}"); c.close()
            c, p, _ = page("practice", width, theme); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"practice {width} {theme}"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
