"""Plan, Materials and Rooms in a real browser, at 390 and 1280 px, by day and in the evening: no sideways scroll, the words that carry each state, and the same requests as before.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/pages.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, PLAN, fixtures, iso, launch, T, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, width=1280, theme="off"):
        sent = []; c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}')")
        def api(r, q):
            path = q.url.split("/api")[1]
            if q.method == "PATCH" and path == "/plan/day": sent.append(json.loads(q.post_data)); return r.fulfill(json=PLAN)
            if q.method == "DELETE": sent.append(path); return r.fulfill(json={"deleted": True})
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/" + route); p.locator(".mth").wait_for(); p.wait_for_timeout(200); return c, p, sent
    c, p, sent = page("plan"); check(p.locator(".day").count() == 14, "fourteen days"); pick = p.locator(".day[aria-pressed=true]"); check(pick.count() == 1 and "Today" in pick.text_content() and "today" in p.locator(".day-x h2").inner_text(), "today is chosen")
    p.get_by_role("button", name="Move to the next day").click(); p.get_by_text("Moved to the next day.").wait_for(); check(sent == [{"date": iso(T), "action": "defer"}], f"the action goes to the chosen day: {sent}"); before = p.locator(".day-x h2").inner_text(); p.locator(".day").last.click(); check(p.locator(".day-x h2").inner_text() != before and p.locator(".day[aria-pressed=true]").count() == 1 and p.get_by_role("button", name="Mark as complete").count() == 0, "another day shows its own tasks, and cannot be completed yet"); c.close()
    c, p, sent = page("materials"); check(p.locator(".mrow").count() == 4 and "Processing" in p.locator(".mrow").last.inner_text(), "a card for each file, with its state in words")
    p.get_by_role("button", name="Delete uploaded file").first.click(); d = p.locator("dialog[open]"); check("This cannot be undone." in d.inner_text() and "the answers you gave to them" in d.inner_text(), "the wording of the deletion is unchanged"); d.get_by_role("button", name="Keep file").click(); check(not sent, "keeping the file sends nothing"); c.close()
    # several files: one request for each, two at a time, and a refusal for sending too much loses none
    c, p, _ = page("materials"); held = []; p.route("**/api/upload", lambda r: held.append(r)); file = lambda n: {"name": n, "mimeType": "text/plain", "buffer": b"Heat flows."}
    names = lambda state: [x.split(chr(10))[0] for x in p.locator(f".mrow[data-state={state}]").all_inner_texts()]
    p.locator("input[type=file]").set_input_files([file(f"n{i}.txt") for i in range(1, 5)]); p.wait_for_timeout(200); check(len(held) == 2 and names("sending") == ["n1.txt", "n2.txt"] and names("waiting") == ["n3.txt", "n4.txt"], f"two requests, and two files wait: {len(held)} {names('sending')} {names('waiting')}")
    check("Two files are read at a time" in p.locator(".mrow[data-state=waiting]").first.inner_text(), "a file that waits says why"); held[0].fulfill(status=400, json={"error": "That type of file cannot be read."}); p.locator(".mrow[data-state=failed]").wait_for(); p.wait_for_timeout(100); check("That type of file cannot be read." in p.locator(".mrow[data-state=failed]").inner_text() and len(held) == 3, "a refused file says why, and the next is sent")
    held[1].fulfill(status=429, headers={"Retry-After": "600"}, json={"error": "You have added many files in the last hour. Try again later."}); p.get_by_text("You have added many files in the last hour").wait_for(); check(names("waiting") == ["n2.txt", "n4.txt"] and len(held) == 3 and "sent again at" in p.locator("main [role=status]").first.inner_text(), f"too many: the rest wait, with the time: {names('waiting')}")
    p.locator(".mrow[data-state=waiting]").last.get_by_role("button", name="Remove").click(); check(names("waiting") == ["n2.txt"], "a file that waits can be removed"); p.evaluate("location.hash = '#app/help'"); p.locator(".rw").first.wait_for(); p.evaluate("location.hash = '#app/materials'"); p.locator(".mrow[data-state=waiting]").wait_for(); check(names("waiting") == ["n2.txt"], "the files are still there after another page"); c.close()
    c, p, _ = page("rooms"); p.get_by_label("Room code").fill("short"); p.get_by_role("button", name="Join room").click(); check(p.get_by_role("alert").count() == 1, "a wrong code is refused in words"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            for route in ("plan", "materials", "rooms"):
                c, p, _ = page(route, width, theme); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{route} {width} {theme}: no sideways scroll"); check(p.evaluate("(document.documentElement.dataset.theme === 'evening')") == (theme == "on"), f"{route} {width} {theme}: the colours of the time")
                if "--shots" in sys.argv: p.screenshot(path=f"p-{route}-{width}-{theme}.png", full_page=True)
                c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
