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
    c, p, sent = page("plan"); check(p.locator(".wk-pick").count() == 14 and p.locator(".wl li").count() == 7, "fourteen days, and the week in full"); pick = p.locator(".wk-pick[aria-pressed=true]"); check(pick.count() == 1 and "Today" in pick.text_content(), "today is chosen")
    p.get_by_role("button", name="Defer").click(); p.get_by_text("Moved to the next day.").wait_for(); check(sent == [{"date": iso(T), "action": "defer"}], f"the action goes to the chosen day: {sent}"); p.locator(".wk-pick").last.click(); check(p.get_by_role("heading", name="Next week").count() == 1 and p.locator(".wl li[data-sel=true]").count() == 1, "a day of the second week shows its own week"); check(p.locator(".hroad").count() == 1, "the road is in the header"); c.close()
    c, p, _ = page("plan", 390); box = p.locator(".wk [data-state=today]").bounding_box(); check(box["x"] >= 0 and box["x"] + box["width"] <= 390, f"today is in view on a phone: {box}"); c.close()
    c, p, sent = page("materials"); check(p.locator(".stops li").all_inner_texts() == [f"{n}\nWaiting" for n in ("Reading", "Summary", "Cards", "Ready")] or [x.split("\n")[-1].lower() for x in p.locator(".stops li").all_inner_texts()] == ["waiting"] * 4, "each stop says its state")
    p.get_by_role("button", name="Delete uploaded file").first.click(); d = p.locator("dialog[open]"); check("This cannot be undone." in d.inner_text() and "the answers you gave to them" in d.inner_text(), "the wording of the deletion is unchanged"); d.get_by_role("button", name="Keep file").click(); check(not sent, "keeping the file sends nothing"); c.close()
    c, p, _ = page("rooms"); p.get_by_label("Room code").fill("short"); p.get_by_role("button", name="Join room").click(); check(p.get_by_role("alert").count() == 1, "a wrong code is refused in words"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            for route in ("plan", "materials", "rooms"):
                c, p, _ = page(route, width, theme); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{route} {width} {theme}: no sideways scroll"); check(p.evaluate("(document.documentElement.dataset.theme === 'evening')") == (theme == "on"), f"{route} {width} {theme}: the colours of the time")
                if "--shots" in sys.argv:
                    if route == "rooms": p.evaluate("""() => { const u = document.createElement('section'); u.className = 'box'; u.innerHTML = '<h2 class="lab acc">Room: Physics</h2><ul class="lanes"><li class="lane" data-me><b>Asha (you)</b><span class="lane-r"><i style="--p:.6">6</i></span><span>6 of 10</span></li><li class="lane"><b>Ravi</b><span class="lane-r"><i style="--p:1">10</i></span><span>10 of 10</span></li><li class="lane"><b>Tara</b><span class="lane-r"></span><span>Not in a session</span></li></ul>'; document.querySelector('.set').prepend(u); }""")
                    p.screenshot(path=f"p-{route}-{width}-{theme}.png", full_page=True)
                c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
