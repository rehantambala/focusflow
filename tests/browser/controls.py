"""Every setting does what its line says: what is sent, and what changes on the page. docs/CONTROLS.md lists the controls and names these checks.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/controls.py"""
import datetime, json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, DECKS, fixtures, launch, pick, user
START = {"redSheet": True, "notebook": True, "lookBack": True, "smallStep": True, "studyMeeting": False, "spacedReview": True, "answerFirst": True, "mixedPractice": True, "focusTimer": False}
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, ready, width=1280, motion="reduce", clock=False, minutes=0, **methods):
        prefs = {"restDay": "none", "dailyGoalMinutes": 55, "focusTimerMinutes": minutes, "methods": {**START, **methods}}; me = user() | {"preferences": prefs, "hasPassword": True}; sent = []
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion=motion); c.add_init_script(f"localStorage.getItem('ff.user')||localStorage.setItem('ff.user',{json.dumps(json.dumps(me))});localStorage.getItem('ff.evening')||localStorage.setItem('ff.evening','off')")
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method != "GET": sent.append((q.method, path, q.post_data_buffer.decode("utf8", "replace") if path == "/upload" else json.loads(q.post_data or "{}")))
            if path == "/me/preferences": prefs.update({k: v for k, v in sent[-1][2].items() if k != "methods"}); prefs["methods"].update(sent[-1][2].get("methods", {})); return r.fulfill(json={"preferences": prefs})
            if path == "/me" and q.method == "PATCH": me.update(sent[-1][2]); return r.fulfill(json={"user": me})
            if path == "/me": return r.fulfill(json={"user": me})
            if path == "/upload": return r.fulfill(json={"id": "d1", "deckId": "d1", "status": "processing"})
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page()
        if clock: p.clock.install(time=datetime.datetime(2026, 12, 24, 11, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=5, minutes=30))))
        p.goto(BASE + "#app/" + route); p.locator(ready).first.wait_for(); return c, p, sent

    # The focus timer: in a session, for its length, one polite notice, and nothing when it is off.
    for minutes, chosen in ((25, 0), (50, 50)):
        c, p, _ = page("session?new=1", ".sheet-c", clock=True, minutes=chosen, focusTimer=True); check(p.get_by_text(f"Focus timer: {minutes} minutes left.").count() == 1, f"the timer begins at {minutes}")
        p.clock.run_for(60_000 * 2); p.get_by_text(f"Focus timer: {minutes - 2} minutes left.").wait_for(); check(p.locator(".focus-n").inner_text() == "", "nothing is said before the end"); p.clock.fast_forward((minutes - 2) * 60_000 + 1000); p.clock.run_for(1500)
        said = f"{minutes} minutes are over. Rest for {5 if minutes == 25 else 10}, then go on."; note = p.locator(".focus-n[role=status]"); note.get_by_text(said).wait_for(); check(p.get_by_text("Focus timer:").count() == 0, "the count stops"); p.clock.run_for(120_000); check(p.get_by_text(said).count() == 1, "one notice only")
        p.locator(".sure").nth(1).click(); p.get_by_role("button", name="Good").click(); p.wait_for_timeout(200); check(p.get_by_text("Card 2 of").count() == 1 and p.locator("audio").count() == 0, "the session goes on, without a sound"); c.close()
    c, p, _ = page("session?new=1", ".sheet-c"); check(p.get_by_text("Focus timer").count() == 0 and p.locator(".focus-n").count() == 0, "no timer while it is off"); c.close()
    c, p, sent = page("settings", "h1", focusTimer=True); pick(p, "Focus timer", "50 minutes, then 10 off"); p.wait_for_timeout(150); check(sent[-1][2] == {"focusTimerMinutes": 50}, "its length is saved"); pick(p, "Focus timer", "Off"); p.wait_for_timeout(200); check(sent[-1][2] == {"methods": {"focusTimer": False}} and p.get_by_label("Focus timer").count() == 0, "Off turns the method off"); c.close()

    c, p, _ = page("practice", ".rw"); words = p.locator(".rws").inner_text().upper(); check("MIXED" in words and "MISTAKES" in words, "both are in Practice while they are on"); c.close()
    c, p, _ = page("practice", ".rw", mixedPractice=False, notebook=False); words = p.locator(".rws").inner_text().upper(); check("MIXED" not in words and "MISTAKES" not in words, "Mixed and Mistakes leave Practice with their methods"); c.close()

    # Settings: what each one sends, or changes on this device.
    c, p, sent = page("settings", "h1", motion="no-preference"); last = lambda: (p.wait_for_timeout(200), sent[-1][2])[1]; root = lambda js: p.evaluate("document.documentElement." + js)
    size = lambda: p.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)"); before = size(); pick(p, "Text size", "Large"); check(size() > before, "Large makes the words bigger"); pick(p, "Text size", "Default"); check(size() == before, "Default brings them back")
    check(root("classList.contains('fx')"), "motion is on"); pick(p, "Motion", "Reduce motion"); p.wait_for_timeout(100); check(not root("classList.contains('fx')"), "Reduce motion stops it"); pick(p, "Evening colours", "Always on"); p.wait_for_timeout(500); check(root("dataset.theme") == "evening", "Evening colours change the page")
    pick(p, "Stop time", "20:00"); check(last() == {"stopHour": 20}, "the stop time is saved"); pick(p, "Start of the study day", "06:00"); check(last() == {"rolloverHour": 6}, "the start of the study day is saved"); pick(p, "Daily goal", "90 minutes"); check(last() == {"dailyGoalMinutes": 90}, "the daily goal is saved"); pick(p, "Rest day", "Saturday"); check(last() == {"restDay": "saturday"}, "the rest day is saved")
    n = len(sent); pick(p, "Exam", "NEET"); p.wait_for_timeout(150); check(len(sent) == n, "the exam waits for its button"); p.get_by_role("button", name="Save exam").click(); got = last(); check(got["exam"] == "NEET" and "examDate" in got, "the exam and its date are saved together")
    pick(p, "Explanations in", "Hindi"); p.wait_for_timeout(500); check(sent[-1][2] == {"language": "Hindi"} and "सेटिंग" in p.locator("h1").inner_text(), "the language changes the app"); c.close()
    c, p, sent = page("settings", "h1"); check("emind" not in p.locator("main").inner_text(), "no reminder is offered"); check(p.evaluate("[...document.querySelectorAll('.setg .opt')].every(o => o.querySelector('small'))"), "each setting has a line that says what it does"); c.close()
    c, p, _ = page("methods", ".mc"); check(p.evaluate("[...document.querySelectorAll('.mc [role=switch]')].every(s => document.getElementById(s.getAttribute('aria-describedby'))?.textContent.match(/^(On|Off): /))"), "each method says what its switch changes"); c.close()

    # Materials: the two boxes go with the file.
    for label, field in (("Read every page with the model (uses more of your allowance)", "every"), ("These are handwritten notes", "handwritten")):
        c, p, sent = page("materials", ".drop"); p.get_by_label(label).check(); p.locator("input[type=file]").set_input_files({"name": "qa.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4 qa"}); p.wait_for_timeout(500); ups = [x for x in sent if x[1] == "/upload"]
        check(len(ups) == 1 and f'name="{field}"' in ups[0][2], f"{field} is sent with the file: {[x[1] for x in sent]}"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
