"""Methods, Settings and the end of the day in a real browser: switches that save and hide, choices sent as short words, and every page at two widths in both themes.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/methods.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, finished, fixtures, launch, user, week
START = {"redSheet": True, "notebook": True, "lookBack": True, "smallStep": True, "studyMeeting": False, "spacedReview": True, "answerFirst": True, "mixedPractice": True, "focusTimer": False}
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, width=1280, theme="off", base=fixtures, **methods):
        prefs = {"restDay": "none", "dailyGoalMinutes": 55, "reminderEnabled": False, "reminderTime": "18:00", "focusTimerMinutes": 0, "methods": {**START, **methods}}; me = user() | {"preferences": prefs}; sent, state = [], {"fail": False, "week": {**week(True), "lookBack": None, "step": None}}
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); c.add_init_script(f"localStorage.getItem('ff.user')||localStorage.setItem('ff.user',{json.dumps(json.dumps(me))});localStorage.setItem('ff.evening','{theme}')")
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method != "GET": sent.append((path, json.loads(q.post_data or "{}")))
            if path == "/me/preferences":
                if state["fail"]: return r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."})
                new = sent[-1][1]; prefs.update({k: v for k, v in new.items() if k != "methods"}); prefs["methods"].update(new.get("methods", {})); return r.fulfill(json={"preferences": prefs})
            if path == "/me" and q.method == "GET": return r.fulfill(json={"user": me})
            if path == "/me/step": state["week"]["step"] = {"id": sent[-1][1]["step"], "kept": 2, "of": 3, "days": [True, True, False]}; return r.fulfill(json={"ok": True})
            if path == "/me/look-back": return r.fulfill(json={"lookBack": sent[-1][1]})
            return r.fulfill(json=state["week"]) if path == "/me/week" else base(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/" + route); p.locator("main h1").wait_for(); return c, p, sent, state
    c, p, sent, state = page("methods"); p.locator(".mc").first.wait_for(); check(p.locator(".mc").count() == 9 and "7 of 9 on" in p.locator("main").inner_text().lower(), "nine cards, seven on")
    p.locator("#r1").fill("1"); p.locator("#r2").fill("18"); check(p.locator("#r1").get_attribute("aria-valuetext") == "1 day" and "day before" in p.locator("[aria-live]").first.inner_text() and p.locator(".mix .card").count() >= 2, f"the day before: the preview follows the sliders: {p.locator('[aria-live]').first.inner_text()[:90]} {p.locator('.mix .card').count()}")
    p.locator("#r2").fill("23"); check(p.locator(".mix").count() == 0, "after the stop time nothing is set"); p.get_by_role("button", name="Show today’s choice").click(); check(p.locator("#r1").get_attribute("aria-valuetext") != "1 day", "today’s choice comes back")
    sw = p.get_by_role("switch", name="Red sheet"); check(sw.get_attribute("aria-checked") == "true", "the switch is on"); sw.focus(); p.keyboard.press("Space"); p.locator("[role=status]", has_text="Saved").wait_for()
    check(sent[-1] == ("/me/preferences", {"methods": {"redSheet": False}}) and sw.get_attribute("aria-checked") == "false" and "6 of 9 on" in p.locator("main").inner_text().lower(), "one switch sends one method, and the count follows")
    state["fail"] = True; p.get_by_role("switch", name="Look back").click(); p.get_by_role("alert").wait_for(); check(p.get_by_role("switch", name="Look back").get_attribute("aria-checked") == "true", "a switch that was not saved stays as it was"); state["fail"] = False
    for name, n in (("From Japan 5", 5), ("Evidence-rated 3", 3), ("Other 1", 1), ("All 9", 9)): p.get_by_role("button", name=name).click(); check(p.locator(".mc").count() == n and p.locator(".flt [aria-pressed=true]").count() == 1, f"filter {name}")
    p.evaluate("location.hash = '#app/practice'"); p.locator(".rw").first.wait_for(); check("RED SHEET" not in p.locator(".rws").inner_text().upper() and p.locator(".rw").count() == 5, "the red sheet goes with its method"); c.close()
    for on in (False, True):
        c, p, *_ = page("today", studyMeeting=on); p.get_by_role("button", name="Menu").first.click(); p.locator("#menu").wait_for(); words = [x.lower() for x in p.locator("#menu .menu-m a").all_text_contents()]; check(("study room" in words) == on and "how methods are chosen" in words, f"Study room in the menu: {on}"); c.close()
    c, p, sent, _ = page("today", base=finished); p.locator(".kz").wait_for(); p.get_by_role("button", name="Review cards on each study day").click(); p.get_by_text("Kept on 2 of 3 study days so far.").wait_for(); check(sent[-1] == ("/me/step", {"step": "cards"}), "the small step is one short word")
    p.get_by_role("button", name="Save look back").click(); check(p.get_by_role("alert").count() == 1 and sent[-1][0] == "/me/step", "both questions are asked for"); p.get_by_role("button", name="Starting on time").click(); p.get_by_role("button", name="Start earlier").click(); p.get_by_role("button", name="Save look back").click(); p.get_by_text("Look back saved.").wait_for(); check(sent[-1] == ("/me/look-back", {"worked": "start", "change": "earlier"}), "the look back is two short words"); check(p.locator(".mth").count() == 1, "the method note is shown"); c.close()
    c, p, *_ = page("today", base=finished, lookBack=False, smallStep=False); p.locator(".wkx").wait_for(); check(p.locator(".kz").count() == 0 and p.get_by_text("Look back in two minutes").count() == 0 and p.locator(".mth").count() == 0, "both are gone when their methods are off"); c.close()
    c, p, sent, _ = page("settings"); p.get_by_label("Daily goal").select_option(label="30 minutes"); p.locator("[role=status]", has_text="Saved.").first.wait_for(); p.get_by_label("Rest day").select_option(label="Sunday"); p.wait_for_timeout(150); p.get_by_role("switch", name="Remind me once a day").click(); p.get_by_label("Reminder time").fill("17:30"); p.get_by_label("Reminder time").blur(); p.wait_for_timeout(300)
    check([x[1] for x in sent] == [{"dailyGoalMinutes": 30}, {"restDay": "sunday"}, {"reminderEnabled": True}, {"reminderTime": "17:30"}], f"each choice is sent by itself: {sent}"); check(p.get_by_text("Reminders are not sent yet.").is_visible(), "nothing is promised about reminders"); check(p.get_by_label("Focus timer").count() == 0, "no timer lengths while the timer is off")
    p.get_by_label("Exam", exact=True).select_option(label="NEET"); p.wait_for_timeout(150); check(sent[-1][1] == {"reminderTime": "17:30"}, "the exam waits for its own button"); c.close()
    c, p, *_ = page("settings", focusTimer=True); check(p.get_by_label("Focus timer").is_visible(), "the lengths are there when it is on"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            for route, base in (("methods", fixtures), ("settings", fixtures), ("today", finished)):
                c, p, *_ = page(route, width, theme, base, focusTimer=True); p.wait_for_timeout(200); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{route} {width} {theme}: no sideways scroll")
                if "--shots" in sys.argv: p.screenshot(path=f"m-{route}-{width}-{theme}.png", full_page=True)
                c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
