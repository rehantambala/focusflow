"""Today without its material, Materials with few files, the page check, and one main action a page, in a real browser.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/balance.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, CHOSEN, DECKS, PLAN, SESSION, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
EMPTY = {"recall": [], "mixed": [], "dueCount": 0, "returning": 0, "minutes": 1}
saved = lambda *decks: {"attempt": "old", "queue": [{"kind": "recall", "deck": d, "id": f"c{i}", "q": "Q", "a": "A", "topic": "T"} for i, d in enumerate(decks)], "n": 1, "log": [{}], "spent": 5}
with sync_playwright() as pw:
    b = launch(pw)
    def page(route, width=1440, theme="off", answers={}, session=None, ready="h1"):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); sent = []
        c.add_init_script(f"if(!sessionStorage.seeded){{sessionStorage.seeded=1;localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','{theme}');" + (f"localStorage.setItem('ff.session',{json.dumps(json.dumps(session))});" if session else "") + "}")
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method != "GET": sent.append((q.method, path, json.loads(q.post_data or "{}")))
            if path in answers and q.method == "GET": return r.fulfill(json=answers[path])
            if path.endswith("/check") and q.method != "GET": return r.fulfill(json={"ok": True}, status=202 if q.method == "POST" else 200)
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/" + route); p.locator("main " + ready).first.wait_for(); p.wait_for_timeout(250); return c, p, sent
    fits = lambda p, what: check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{what}: no sideways scroll")

    # Today: a topic without material is not a task, and a session whose file is gone is not offered.
    topics = [x["topic"] for x in PLAN["days"][0]["tasks"]]; today = lambda without, decks=("d1", "d2"): {"day": PLAN["days"][0], "due": [], "source": "planner", "feasibility": None, "chosen": CHOSEN, "without": without, "decks": list(decks)}
    c, p, _ = page("today", answers={"/today": today(topics[:1])}); text = p.locator("main").inner_text(); check(f"You have no material on {topics[0]}" in text and p.locator(".cards h3", has_text=topics[0]).count() == 0 and p.locator(".cards h3", has_text=topics[1]).count() >= 1, f"only the topic without material is left out of {topics}"); c.close()
    none = {"ids": [], "kind": None, "minutes": 25, "reason": "nothing"}; c, p, _ = page("today", answers={"/today": today(topics) | {"chosen": none}, "/session": EMPTY}); check(p.locator(".hero .tk.big, .tk.big").first.inner_text().lower() == "add study material" and "Nothing in today’s plan can be studied yet" in p.locator("main").inner_text(), "with no material at all, it says what to do"); c.close()
    c, p, _ = page("today", answers={"/today": today([])}, session=saved("d1", "d1", "d1")); check(p.locator(".tk.big").first.inner_text().lower() == "continue session", "a session whose file is there goes on"); c.close()
    c, p, _ = page("today", answers={"/today": today([])}, session=saved("d1", "gone", "gone")); text = p.locator("main").inner_text(); check("continue session" not in text.lower() and "The file of your last session was deleted" in text and p.evaluate("localStorage.getItem('ff.session')") is None, "a session whose file is gone is not offered, and it says why"); c.close()
    c, p, _ = page("today", answers={"/today": today([])}, session=saved("d1", "gone", "d1")); check(p.locator(".tk.big").first.inner_text().lower() == "continue session" and p.evaluate("JSON.parse(localStorage.getItem('ff.session')).queue.length") == 2, "what is left of a session goes on"); c.close()

    c, p, _ = page("today", answers={"/today": today(topics, []) | {"chosen": none, "feasibility": {"hoursNeeded": 32, "hoursAvailable": 20, "shortfallHours": 12, "feasible": False, "topics": 9, "daysLeft": 40, "deferred": []}}, "/session": EMPTY}); check("hours short" in p.locator("main").inner_text(), "the hours short are said also when no task is left to show"); c.close()

    # Materials: even rows with few files, one state and at most one main button for each.
    for width in (390, 1180, 1440):
        for theme in ("off", "on"):
            for n in (0, 1, 2, 3):
                c, p, _ = page("materials", width, theme, {"/decks": [DECKS[0] | {"_id": f"x{i}"} for i in range(n)]}, ready=".drop"); name = f"{width} {theme} {n} files"; fits(p, name)
                row = p.evaluate("(() => { const m = document.querySelector('.mt').getBoundingClientRect(), r = [...document.querySelectorAll('.mt > li')].map(e => e.getBoundingClientRect()); return { free: m.right - Math.max(...r.map(x => x.right)), over: r.some((a, i) => r.some((b, j) => i < j && a.left < b.right - 8 && b.left < a.right - 8 && a.top < b.bottom - 8 && b.top < a.bottom - 8)) }; })()")
                check((row["free"] < 30 or n > 2) and not row["over"], f"{name}: the row is full and nothing overlaps: {row}"); check(p.evaluate("[...document.querySelectorAll('.mrow:not(.drop)')].every(e => e.querySelectorAll('.tk').length === 1 && e.querySelectorAll('.st b').length === 1)"), f"{name}: one state and one main button"); c.close()
    bad = DECKS[0] | {"_id": "f", "status": "failed", "failure": {"cause": "busy", "message": "The model did not answer."}, "cards": [], "mcqs": []}; c, p, _ = page("materials", answers={"/decks": [bad]}, ready=".drop"); check(p.locator(".mrow:not(.drop) .tk").count() == 1, "a file that failed has Try again as its button"); c.close()

    # Check what we read.
    for width in (390, 1440):
        for theme in ("off", "on"):
            name = f"check {width} {theme}"; pages = [{"n": k, "checked": k == 1, "problem": None, **({"empty": True} if k == 4 else {})} for k in range(1, 5)]; held = {"/decks/d1/check": {"title": "Databases.pdf", "unit": "page", "pages": pages}}
            c, p, sent = page("check?deck=d1", width, theme, held, ready=".pc img"); fits(p, name); p.wait_for_timeout(300)
            check(p.evaluate("(() => { const f = document.querySelector('.pc figure').getBoundingClientRect(), i = document.querySelector('.pc img').getBoundingClientRect(); return i.height > 100 && i.top - f.top < 20; })()"), f"{name}: the picture begins at the top of its box")
            p.evaluate("scrollTo({ top: 420, behavior: 'instant' })"); p.wait_for_timeout(150); at = p.evaluate("(() => { const a = document.querySelector('.pc-at').getBoundingClientRect(), n = document.querySelector('.nbar').getBoundingClientRect(); return { under: a.top < n.bottom - 1, seen: a.bottom > 0 && a.top < innerHeight, words: document.querySelector('.pc-at').innerText }; })()")
            check(at["seen"] and not at["under"] and "Page 2 of 4" in at["words"] and "1 of 4" in at["words"], f"{name}: the page and the progress stay in view: {at}")
            p.get_by_role("button", name="Use the text of all remaining pages").click(); d = p.get_by_role("dialog"); d.wait_for(); check("2 pages are used" in d.inner_text() and "1 of them has no text" in d.inner_text() and not sent, f"{name}: it asks once, and says what happens"); d.get_by_role("button", name="Use all remaining pages").click(); p.get_by_role("heading", name="Hand over your notes").wait_for()
            check([(m, x.get("page"), x.get("rest")) for m, _, x in sent] == [("PUT", 2, None), ("PUT", None, True), ("POST", None, None)], f"{name}: this page, the rest, then the cards: {sent}"); c.close()
    c, p, _ = page("check?deck=d1", answers={"/decks/d1/check": {"title": "D", "unit": "page", "rereadCalls": 2, "pages": [{"n": 1, "checked": False, "problem": None}, {"n": 2, "checked": False, "problem": None}]}}, ready=".pc"); check(p.get_by_role("button", name="Use the text of all remaining pages").count() == 0, "not for text from the simple reader"); c.close()

    # One main action on each page.
    for width in (390, 1440):
        c, p, _ = page("progress", width, ready=".pg"); check(p.locator("main .tk:not(.out)").count() == 1 and p.get_by_role("link", name="Practise the weakest chapters").count() == 1, f"progress {width}: the weakest chapters are the main action"); fits(p, "progress"); c.close()
        c, p, _ = page("notebook", width, ready=".bk"); check(p.locator("main .tk:not(.out)").count() == 1 and p.locator("main .tk").first.inner_text().lower() == "answer them as a session", f"mistake book {width}: the session is the one main action"); c.close()
    c, p, _ = page("practice", answers={"/today": today([], []), "/session": EMPTY, "/mistakes": {"items": [], "counts": {"total": 0, "open": 0, "due": 0, "clearedThisWeek": 0, "byCause": {}}}}); check("Nothing to practise yet" .upper() in p.locator("h1").inner_text().upper() and p.locator("main .tk").count() == 1, "an empty Practice gives one button"); c.close()
    c, p, _ = page("practice", answers={"/today": today([]), "/session": EMPTY, "/mistakes": {"items": [], "counts": {"total": 0, "open": 0, "due": 0, "clearedThisWeek": 0, "byCause": {}}}}); check(p.locator("a.rw[href='#app/test']").count() == 1, "with a file and nothing due, the mock test is still offered"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
