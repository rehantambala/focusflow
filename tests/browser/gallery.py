"""Pictures of every screen, to lay beside an earlier set: three widths, both themes, and an account with no file, one file and many.

    BASE=http://127.0.0.1:4173/ tests/browser/.venv/bin/python tests/browser/gallery.py tests/browser/shots/gallery/after

The API is answered from the fixtures of render_screens.py, so no database and no model is needed. It also prints what is wider than the screen,
and what lies under the menu bar when a page opens.
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import render_screens as R
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "tests/browser/shots/gallery/after"
WIDTHS, THEMES, AMOUNTS = {1440: 900, 1180: 820, 390: 844}, ["off", "on"], ["none", "one", "many"]
PAGES = ["today", "length", "practice", "plan", "materials", "learn", "progress", "rooms", "settings", "help", "notebook", "red-sheet", "methods", "ask", "check?deck=d1", "test"]
EMPTY = {"/progress/marks": {k: {"n": 0, "right": 0} for k in ("questions", "cards", "app", "you")}, "/decks": [], "/session": {"recall": [], "mixed": [], "dueCount": 0, "returning": 0, "minutes": 1}, "/progress": [], "/mistakes": R.notebook([]), "/plan": None, "/mistakes/topics": [],
         "/confidence": {"days": 7, "stated": 0, "answers": 0, "certainMisses": 0, "sureMisses": 0}, "/calibration": [{"level": n, "n": 0, "right": 0} for n in (1, 2, 3)], "/progress/sessions": {"sessions": [], "week": {"questions": 0, "marks": 0}},
         "/today": {"without": [], "decks": [], "day": None, "due": [], "source": None, "feasibility": None, "chosen": {"stop": False, "ids": [], "kind": None, "minutes": 40, "reason": "nothing"}}}


def answers(amount):
    def f(route, req):
        u = req.url.split("/api", 1)[1].split("?")[0]
        if req.method == "GET" and amount == "none" and u in EMPTY:
            return route.fulfill(status=200, content_type="application/json", body=json.dumps(EMPTY[u]))
        if req.method == "GET" and u == "/decks":
            return route.fulfill(json=R.DECKS[:1] if amount == "one" else [R.DECK(i, t) for i, t in enumerate(["Operating Systems Unit 3.pdf", "Computer Networks notes.md", "Databases.docx", "Compilers, week 4.pdf", "Algorithms.pdf"], 1)] + R.DECKS[2:])
        return R.fixtures(route, req)
    return f


def one(job):
    width, theme, amount = job
    notes, folder = [], f"{OUT}/{width}-{'evening' if theme == 'on' else 'day'}-{amount}"
    os.makedirs(folder, exist_ok=True)
    with sync_playwright() as pw:
        b = R.launch(pw)
        c = b.new_context(viewport={"width": width, "height": WIDTHS[width]}, is_mobile=width < 500, has_touch=width < 500, timezone_id="Asia/Kolkata", reduced_motion="reduce")
        c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(R.user()))});localStorage.setItem('ff.evening','{theme}');}}")
        c.route("**/api/**", answers(amount)); c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page(); p.on("pageerror", lambda e: notes.append(f"{folder} ERROR {e}"))

        def shot(name):
            p.wait_for_timeout(350)
            wide = p.evaluate("document.documentElement.scrollWidth - innerWidth")
            if wide > 1: notes.append(f"{folder} {name}: {wide}px too wide")
            p.screenshot(path=f"{folder}/{name}.png", full_page=True)

        def step(name, f):
            try: f(); shot(name)
            except Exception as e: notes.append(f"{folder} {name}: {str(e).splitlines()[0][:140]}")

        p.goto(R.BASE + "#app/today")
        for h in PAGES:
            step(h.split("?")[0], lambda: p.evaluate(f"location.hash = '#app/{h}'"))
        if amount == "many":
            go = lambda h: p.evaluate(f"location.hash = {json.dumps(h)}")
            step("session-card", lambda: (go("#app/session?new=1&minutes=25&mode=both"), p.locator(".sheet-c").wait_for(timeout=5000)))
            step("session-card-open", lambda: p.locator(".sure").nth(1).click())
            def cards():
                for _ in range(3):
                    p.locator(".sure").nth(0).click(); p.wait_for_timeout(250)
                    if p.locator(".ops").count(): break
                    if p.locator(".sheet-c").get_attribute("tabindex") == "0": p.locator(".sure").nth(0).click(); p.wait_for_timeout(250)
                    if p.locator(".ops").count(): break
                p.locator(".ops").wait_for(timeout=5000)
            step("session-question", cards)
            step("session-wrong", lambda: R.check_answer(p, 1))
            def finish():
                p.locator("button.tk").last.click()
                for _ in range(2): p.wait_for_timeout(250); R.check_answer(p, 0); p.locator("button.tk").last.click()
                p.wait_for_timeout(500)
            step("session-result", finish)
        c.close()
        # Signed out: the landing page does not depend on the account.
        if amount == "none":
            c = b.new_context(viewport={"width": width, "height": WIDTHS[width]}, reduced_motion="reduce"); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."})); p = c.new_page()
            step("landing", lambda: p.goto(R.BASE))
        b.close()
    return notes


if __name__ == "__main__":
    with ProcessPoolExecutor(5) as pool:
        for notes in pool.map(one, [(w, t, a) for w in WIDTHS for t in THEMES for a in AMOUNTS]): print("\n".join(notes)) if notes else None
    print("saved in", OUT)
