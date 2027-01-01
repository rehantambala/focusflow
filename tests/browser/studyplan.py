# The study plan at 390 px in both themes, against a running app (BASE) and its database. Registers a throwaway qa- account and deletes it.
#   npm --prefix client run build && node scripts/stub_e2e.mjs studyplan          (a temporary database and a stand-in for the agents; OUT for the pictures)
import datetime, os, secrets, sys
from playwright.sync_api import sync_playwright

BASE, OUT = os.environ.get("BASE", "http://127.0.0.1:5173"), os.environ.get("OUT", "")
EMAIL, PW = f"qa-plan-{secrets.token_hex(4)}@example.com", "Qa-" + secrets.token_urlsafe(12)
EXAM = (datetime.date.today() + datetime.timedelta(days=20)).isoformat() # near enough that an hour a day cannot hold the syllabus
fails = []
def check(ok, what):
    if not ok: fails.append(what)

def api(page, method, path, body=None):
    return page.evaluate("""async ([m, p, b]) => { const r = await fetch('/api' + p, { method: m, headers: { 'x-requested-with': 'focusflow', 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
      return [r.status, await r.json().catch(() => null)]; }""", [method, path, body])

def fits(page, where):
    over = page.evaluate("() => document.documentElement.scrollWidth - innerWidth")
    check(over <= 0, f"{where}: {over}px of horizontal scroll")
    if OUT: page.wait_for_timeout(1200); page.screenshot(path=f"{OUT}/{where.replace(' ', '-')}.png", full_page=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ("off", "on"):
        name = "day" if theme == "off" else "evening"
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        page.route("https://accounts.google.com/**", lambda r: r.abort())
        errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE)
        email = f"{name}-{EMAIL}"
        status, user = api(page, "POST", "/auth/register", {"email": email, "password": PW, "accept": True})
        check(status == 200, f"register {status}")
        try:
            api(page, "PATCH", "/me", {"exam": "JEE", "examDate": EXAM})
            page.evaluate("([u, t]) => { localStorage.setItem('ff.user', JSON.stringify(u)); localStorage.setItem('ff.evening', t); }", [{**user["user"], "exam": "JEE", "examDate": EXAM}, theme])
            page.goto(f"{BASE}/#app/settings"); page.reload()
            page.get_by_role("button", name="Build my plan").wait_for()
            check(page.get_by_label("Study hours a day").input_value() == "3", f"{name}: default hours a day")
            check(page.get_by_text("are our estimates").count() == 1, f"{name}: estimates are not labelled")
            page.locator("summary", has_text="Mathematics").click()
            first = page.get_by_role("group", name="Sets, relations and functions")
            with page.expect_response(lambda r: "/plan/ratings" in r.url) as saved: first.get_by_role("button", name="3: Confident").click()
            check(saved.value.ok, f"{name}: rating not saved")
            fits(page, f"{name} settings")
            page.get_by_label("Study hours a day").fill("1")
            page.get_by_role("button", name="Build my plan").click()
            page.get_by_text("hours short").first.wait_for()
            check(api(page, "GET", "/plan/settings")[1]["ratings"].get("jee-math-01") == 3, f"{name}: rating not kept")
            page.locator("summary", has_text="Topics left out").click()
            check(page.locator(".feas-list li").count() > 0, f"{name}: left-out topics not listed")
            fits(page, f"{name} settings built")

            page.goto(f"{BASE}/#app/today"); page.locator(".hero").wait_for()
            check(page.locator(".hero").count() == 1 and page.locator(".hero .tk.big").count() == 1, f"{name}: Today does not show exactly one session")
            check(page.get_by_text("You have no material on").count() == 1 and page.locator(".hero .tk.big").inner_text().lower() == "add study material", f"{name}: Today does not say that the topics of the plan have no material, and what to do")  # this account has no file
            check(page.get_by_text("hours short").count() > 0, f"{name}: Today hides the shortfall")
            check("missed" not in page.locator("main").inner_text().lower(), f"{name}: Today speaks of missed days")
            fits(page, f"{name} today")
            page.goto(f"{BASE}/#app/plan"); page.locator(".feas").wait_for()
            fits(page, f"{name} plan")

            status, after = api(page, "POST", "/test/submit", {"attempt": "qa-1", "elapsed": 60, "topics": [{"topic": "Kinetics", "correct": 0, "total": 3}], "answers": []})
            check(status == 200 and after["source"] == "planner", f"{name}: the plan after a mock test ({status})")
            answers = [{"topic": "jee-math-01", "right": r, "level": 3, "kind": "recall"} for r in (True, False, False)]
            check(api(page, "POST", "/results", {"attempt": "qa-2", "topics": [{"topic": "jee-math-01", "correct": 1, "total": 3}], "answers": answers})[0] == 200, f"{name}: results not stored")
            page.goto(f"{BASE}/#app/progress"); page.locator(".heat").wait_for()
            check(page.locator(".heat .cell:visible").count() >= 54, f"{name}: a cell for every chapter")
            check(page.locator(".heat .cell", has_text="Sets, relations and functions").locator("b").inner_text() == "33%", f"{name}: the figure in the cell")
            fits(page, f"{name} progress")
            page.locator(".heat summary").click(); page.get_by_role("columnheader", name="Confident errors").wait_for()
            fits(page, f"{name} progress table")
            check(not errors, f"{name}: page errors {errors[:2]}")
        finally:
            check(api(page, "DELETE", "/me", {"password": PW})[0] == 200, f"{name}: the account {email} was not removed")
            page.close()
    browser.close()
print("\n".join(fails[:12]) if fails else "study plan: all checks passed")
sys.exit(1 if fails else 0)
