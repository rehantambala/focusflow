"""The state cards in a real browser: each says where, what happened and one real next step; no server words reach the page. Then the account form: its fields, its rules and a paste.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/states.py"""
import json, re, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
SECRET = "MongoServerError: E11000 at /srv/app/index.js:41 id 65f0c0ffee"
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, answer=fixtures, width=1280, theme="off", store=""):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}');{store}"); c.route("**/api/**", answer); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/" + route); return c, p
    broken = lambda r, q: r.fulfill(status=500, json={"error": SECRET}); none = lambda r, q: r.fulfill(json=[]) if q.url.endswith("/decks") else fixtures(r, q)
    paper = json.dumps(json.dumps({"attempt": "a", "i": 1, "log": [], "elapsed": 30, "at": 0, "qs": [{"deck": "d", "i": k, "topic": "Deadlocks", "q": f"Question {k}?", "options": ["a", "b", "c", "d"], "answer": 0} for k in range(4)]}))
    for route, title in (("plan", "The plan did not load"), ("today", "This page did not load"), ("progress", "This page did not load"), ("notebook", "This page did not load"), ("practice", "This page did not load"), ("red-sheet", "This page did not load")):
        c, p = page(route, broken); p.locator(".stc").wait_for(); text = p.locator("main").inner_text(); check(p.locator(".stc h2").text_content() == title and p.locator("h1").count() == 1, f"{route}: says what failed"); check(not re.search(r"Mongo|E11000|index\.js|65f0|500", text), f"{route}: no server words: {text[:200]}"); c.close()
    calls = []; state = {"ok": False}
    def later(r, q): calls.append(q.url); return fixtures(r, q) if state["ok"] else r.fulfill(status=500, json={"error": SECRET})
    c, p = page("plan", later); p.locator(".stc").wait_for(); state["ok"] = True; p.get_by_role("button", name="Try again").click(); p.locator(".wl").wait_for(); check(True, "trying again loads the plan"); c.close()
    net = {"up": True}; c, p = page("today", lambda r, q: fixtures(r, q) if net["up"] else r.abort()); p.locator(".wkx").wait_for(); net["up"] = False; c.set_offline(True); p.evaluate("location.hash = '#app/plan'"); p.locator(".stc").wait_for(); check(p.locator(".stc h2").text_content() == "You are offline" and p.locator(".offline").count() == 1, "being offline is said"); check("sent when" not in p.locator("body").inner_text().lower(), "sending later is not promised")
    net["up"] = True; c.set_offline(False); p.get_by_role("button", name="Try again").click(); p.locator(".wl").wait_for(); check(True, "back online, trying again works"); c.close()
    c, p = page("materials", none); p.locator(".stc").wait_for(); check("No files yet" in p.locator(".stc").inner_text() or "NO FILES YET" in p.locator(".stc").inner_text(), "no files: says so")
    with p.expect_file_chooser() as fc: p.locator(".stc").get_by_role("button", name="Choose a file").click()
    fc.value.set_files({"name": "notes.txt", "mimeType": "text/plain", "buffer": b"Heat flows."}); check(p.get_by_text("notes.txt").is_visible(), "the action opens the file chooser")
    p.route("**/api/upload", lambda r: r.fulfill(json={"ok": True})); p.get_by_role("button", name="Analyse 1 file").click(); p.locator(".stc .stops").wait_for(); check("Cards are being made" in p.locator(".stc").text_content() and [x.split("\n")[-1] for x in p.locator(".stops li").all_inner_texts()] == ["Now", "Waiting", "Waiting", "Waiting"], f"each stage has its word: {p.locator('.stops li').all_inner_texts()}"); c.close()
    c, p = page("test", store=f"localStorage.getItem('ff.test')||localStorage.setItem('ff.test',{paper})"); p.locator(".stc").wait_for(); check(p.locator(".stc h2").text_content() == "You left a test halfway", "a paper left halfway: says so"); p.get_by_role("button", name="Resume test").click(); p.get_by_text("Question 1?").wait_for(); check(True, "and it goes on at the same question"); c.close()
    for width in (390, 1280):
        for theme in ("off", "on"):
            for name, answer in (("plan", broken), ("materials", none)):
                c, p = page(name, answer, width, theme); p.locator(".stc").wait_for(); p.wait_for_timeout(150); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{name} {width} {theme}: no sideways scroll")
                if "--shots" in sys.argv: p.screenshot(path=f"s8-{name}-{width}-{theme}.png", full_page=True)
                c.close()
    # the account form
    for width in (390, 1280):
        for theme in ("light", "dark"):
            sent = []; c = b.new_context(viewport={"width": width, "height": 844}, reduced_motion="reduce", color_scheme=theme); c.route("**/api/**", lambda r, q: (sent.append((q.url.split("/api")[1], q.post_data)), r.fulfill(status=401, json={"error": "The email address or the password is not correct."}))[1]); p = c.new_page(); p.goto(BASE); p.locator("#pw").wait_for()
            check((p.locator("#pw").get_attribute("autocomplete"), p.locator("#pw").get_attribute("minlength"), p.locator("#em").get_attribute("autocomplete")) == ("new-password", "8", "email"), "a new account: the password rules are as before")
            p.get_by_role("button", name="Sign in", exact=True).first.click(); check(p.locator("#pw").get_attribute("autocomplete") == "current-password" and p.locator("#pw").get_attribute("minlength") is None, "signing in: no length is asked")
            p.locator("#em").fill("qa-form@example.com"); check(p.evaluate("() => { const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true }); return document.querySelector('#pw').dispatchEvent(e); }"), "pasting a password is not blocked"); p.locator("#pw").fill("x"); p.locator("#pw").press("Enter"); p.locator(".end [role=alert]").wait_for(); check(sent[-1][0] == "/auth/login" and json.loads(sent[-1][1]) == {"email": "qa-form@example.com", "password": "x"}, "the same request as before"); check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"account form {width}: no sideways scroll"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
