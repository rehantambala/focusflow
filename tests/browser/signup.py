"""Who can sign up, in a real browser with a stand-in API: the box on the sign-up form, the question to an older account, and the exams that are offered.

    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/signup.py
"""
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render_screens as rs
from render_screens import BASE, fixtures, user

OUT = os.getenv("OUT", "tests/browser/shots/public"); os.makedirs(OUT, exist_ok=True); bad = []
OPEN = [x for x in rs.EXAM_LINES if x["exam"] not in ("JEE", "NEET")]
def check(ok, what, note=""):
    print(("PASS " if ok else "FAIL ") + what + (f"  {note}" if not ok else "")); ok or bad.append(what)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def page(who=None, width=1180, theme="off", me=None, exams=OPEN, fail=False):
        c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); sent = []
        c.add_init_script(f"if (location.protocol !== 'about:') {{ sessionStorage.setItem('ff-intro','1'); localStorage.setItem('ff.evening','{theme}'); " + (f"if (!localStorage.getItem('ff.user')) localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});" if who else "") + "}")
        def api(r, q):
            u = q.url.split("/api", 1)[1].split("?")[0]
            if q.method != "GET": sent.append((q.method, u, json.loads(q.post_data or "{}")))
            if u == "/auth/exams" or u == "/exams": return r.fulfill(status=500, json={"error": "x"}) if fail else r.fulfill(json=OPEN if u == "/auth/exams" else exams)
            if u == "/me" and q.method == "GET" and me: return r.fulfill(json={"user": me})
            if u == "/me/accept": return r.fulfill(json={"user": {**(who or {}), "accepted": True}})
            if u == "/me" and q.method == "PATCH": return r.fulfill(json={"user": {**(who or {}), **json.loads(q.post_data)}})
            return fixtures(r, q) if who or sent else r.fulfill(status=401, json={"error": "Sign in to continue."})
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
        p = c.new_page(); p.set_default_timeout(10000); p.errors = []; p.on("pageerror", lambda e: p.errors.append(str(e))); return c, p, sent
    options = lambda p, name: (p.get_by_role("combobox", name=name).click(), [next((e["exam"] for e in rs.EXAM_LINES if x.startswith(e["exam"])), x) for x in p.get_by_role("option").all_inner_texts()], p.keyboard.press("Escape"))[1]

    c, p, sent = page(); p.goto(BASE); box = p.locator(".signin input[type=checkbox]"); box.wait_for()
    check(not box.is_checked(), "the box is not ticked beforehand"); check(p.locator(".hero .ser").first.inner_text() == "A study coach for GATE and university exams", "the landing page names only the open exams", p.locator(".hero .ser").first.inner_text())
    check("JEE" not in p.content() and "NEET" not in p.content(), "a closed exam is named nowhere on the landing page")
    links = p.locator(".csn a").evaluate_all("l => l.map(a => [a.getAttribute('href'), a.target, a.rel])"); check(links == [["#terms", "_blank", "noopener"], ["#privacy", "_blank", "noopener"]], "the box links to the Terms and the Privacy notice, in a tab of their own", links)
    p.locator("#em").fill("qa-new@example.com"); p.locator("#pw").fill("river-lantern-47"); go = p.locator(".signin button[type=submit]"); go.click(); p.wait_for_timeout(300); check(not sent and box.evaluate("e => e.matches(':invalid') && document.activeElement === e"), "without the box nothing is sent, and the focus goes to it", sent)
    with c.expect_page() as other: p.locator(".csn a").first.click()
    other.value.wait_for_selector(".pub h1"); check(other.value.locator("h1").inner_text().lower() == "terms" and p.locator("#em").input_value() == "qa-new@example.com" and not box.is_checked(), "reading the Terms keeps the form, and does not tick the box"); other.value.close()
    box.check(); go.click(); p.locator(".setup").wait_for(); check(sent[0] == ("POST", "/auth/register", {"email": "qa-new@example.com", "password": "river-lantern-47", "accept": True}), "with the box, the account is asked for with accept: true", sent[0])
    check(options(p, "Exam") == ["University semester", "GATE", "Other"], "set-up offers only the open exams", options(p, "Exam")); check(not p.errors, "no script error", p.errors); c.close()
    c, p, sent = page(); p.goto(BASE + "#signin"); p.locator("#pw").wait_for(); check(p.locator(".csn").count() == 0, "signing in does not ask for the box"); p.locator("#em").fill("a@example.com"); p.locator("#pw").fill("x" * 9); p.locator(".signin button[type=submit]").click(); p.wait_for_timeout(300); check(sent and sent[0][2] == {"email": "a@example.com", "password": "x" * 9}, "and sends nothing about it", sent); c.close()

    old = user() | {"accepted": False, "hasPassword": True}
    for width, theme in ((1440, "off"), (1440, "on"), (1180, "off"), (1180, "on"), (390, "off"), (390, "on")):
        c, p, _ = page(old, width, theme); p.goto(BASE + "#app/today"); p.locator(".csn").wait_for(); over = p.evaluate("document.documentElement.scrollWidth - innerWidth"); check(over <= 0, f"the question fits at {width} {theme}", over); p.screenshot(path=f"{OUT}/accept-{width}-{'evening' if theme == 'on' else 'day'}.png", full_page=True)
        c.close(); c, p, _ = page(None, width, theme); p.goto(BASE); p.locator(".csn").scroll_into_view_if_needed(); p.wait_for_timeout(200); p.locator(".signin").screenshot(path=f"{OUT}/signup-{width}-{'evening' if theme == 'on' else 'day'}.png"); c.close()
    c, p, sent = page(old); p.goto(BASE + "#app/plan"); p.locator(".csn").wait_for(); check(p.locator("nav.rl, .wkx, .days").count() == 0, "an older account sees the question before any page")
    check(p.get_by_role("link", name="Download my data").get_attribute("href") == "/api/me/export" and p.get_by_role("button", name="Sign out").is_visible(), "it can still download its data and sign out"); p.get_by_role("button", name="Delete account").click(); dlg = p.get_by_role("dialog"); check(dlg.get_by_label("Your password").is_visible(), "and delete the account, with the password"); dlg.get_by_role("button", name="Keep account").click()
    p.goto(BASE + "#privacy"); p.locator(".pub h1").wait_for(); check(True, "the public pages stay open to it"); p.go_back(); p.locator(".csn").wait_for(); p.get_by_role("button", name="Continue").click(); check(not sent, "an unticked box is not sent")
    p.locator(".csn input").check(); p.get_by_role("button", name="Continue").click(); p.locator(".csn").wait_for(state="detached"); p.locator("#main h1").wait_for(); check(sent == [("POST", "/me/accept", {"accept": True})], "the answer is sent once, and the app opens where it was", sent); p.reload(); p.locator("#main h1").wait_for(); check(p.locator(".csn").count() == 0, "it is not asked again"); c.close()
    kept = {k: v for k, v in user().items() if k != "accepted"}; c, p, _ = page(kept, me=old); p.goto(BASE + "#app/today"); p.locator(".csn").wait_for(); check(True, "a profile kept from before the box is checked with the server"); c.close()

    c, p, _ = page(user(), exams=OPEN); p.goto(BASE + "#app/settings"); p.get_by_role("combobox", name="Exam", exact=True).wait_for(); p.wait_for_timeout(300); check(options(p, "Exam") == ["University semester", "GATE", "Other"], "Settings offers only the open exams", options(p, "Exam")); c.close()
    c, p, _ = page(user() | {"exam": "JEE"}, exams=[x for x in rs.EXAM_LINES if x["exam"] != "NEET"]); p.goto(BASE + "#app/settings"); p.wait_for_timeout(600); box = p.get_by_role("combobox", name="Exam", exact=True); check("JEE" in box.inner_text(), "a JEE account still shows JEE", box.inner_text()); c.close()
    new = dict(user()); new.pop("examDate"); c, p, _ = page(new, fail=True); p.goto(BASE); p.get_by_text("The exams could not be read.").wait_for(timeout=15000); check(p.get_by_role("button", name="Plan backwards from this date").is_disabled(), "if the list cannot be read, set-up says so and waits"); c.close()
    b.close()
print(f"{len(bad)} failed" if bad else "all passed"); sys.exit(1 if bad else 0)
