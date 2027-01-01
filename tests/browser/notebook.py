"""The mistake notebook in a real browser: the list, the filter, the empty page, and a redo that is counted once, by keyboard as well.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/notebook.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, MISTAKES, fixtures, launch, notebook, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(width=1280, book=None, broken=False, fail=False):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); c.add_init_script(f"if(!localStorage.getItem('ff.user'))localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))})")
        sent = []
        def api(r, q):
            if q.method == "POST": sent.append((q.url.split("/api")[1], json.loads(q.post_data or "{}")))
            if q.url.endswith("/mistakes") and q.method == "GET" and (book is not None or broken): return r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."}) if broken else r.fulfill(json=book)
            if fail and "/attempt" in q.url: return r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."})
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/notebook"); p.locator("main h1").wait_for(); return c, p, sent
    c, p, sent = page(); check(p.locator("main h1").inner_text().upper() == "MISTAKE BOOK", "the page has its name"); check("1 of 4" in p.locator(".bk-n").inner_text(), "every entry can be reached")
    f = p.get_by_role("group", name="Filter by cause").get_by_role("button"); check([f.nth(i).get_attribute("aria-pressed") for i in range(5)] == ["true"] + ["false"] * 4, "one filter is pressed")
    f.nth(2).focus(); p.keyboard.press("Enter"); check("1 of 1" in p.locator(".bk-n").inner_text() and f.nth(2).get_attribute("aria-pressed") == "true" and p.locator("main p.sr[role=status]").inner_text() == "1 entry shown", "the filter works by keyboard and is announced")
    f.nth(4).click(); check(p.get_by_text("No entry has this cause.").is_visible(), "a cause with no entry says so"); f.nth(0).click()
    # an entry that is due is answered in the book, by keyboard, and marked by the server
    turn = p.get_by_role("button", name="Answer, then turn over"); check(turn.is_disabled(), "the page does not turn before there is an answer"); check("Next time:" not in p.locator(".bk-s").inner_text(), "the right page is blank")
    p.locator(".bk-p .op").nth(1).focus(); p.keyboard.press("Enter"); turn.focus(); p.keyboard.press("Enter"); p.get_by_text("It stays in the book.").wait_for()
    tries = [x for x in sent if "/attempt" in x[0]]; check(len(tries) == 1 and tries[0][0] == f"/mistakes/{MISTAKES[0]['id']}/attempt" and set(tries[0][1]) == {"chosen", "id"} and tries[0][1]["chosen"] == 1, f"it is posted once, with the answer and no verdict: {tries}")
    check(p.evaluate("document.activeElement.textContent") == "The answer", "the focus goes to the answer")
    # the next one is not due: it can be read, and nothing is sent
    p.get_by_role("button", name="Next").click(); check(p.evaluate("document.activeElement.matches('.bk-p h2')"), "the focus goes to the next question"); p.get_by_role("button", name="Recall, then turn over").click()
    check(p.get_by_text("Read only: it is not due yet").is_visible() and len([x for x in sent if "/attempt" in x[0]]) == 1, "an entry that is not due is read only"); c.close()
    # when it cannot be saved the page does not turn, and a second try carries the same id
    c, p, sent = page(fail=True); p.locator(".bk-p .op").first.click(); p.get_by_role("button", name="Answer, then turn over").click(); p.get_by_role("alert").wait_for(); p.get_by_role("button", name="Try again").click(); p.wait_for_timeout(150)
    tries = [x[1]["id"] for x in sent if "/attempt" in x[0]]; check(len(tries) == 2 and len(set(tries)) == 1 and p.locator("[data-turned]").count() == 0, "a second try carries the same id"); c.close()
    c, p, _ = page(390, notebook([])); check(p.get_by_text("Wrong answers appear here automatically").is_visible() and p.locator(".flt, .stats, .bk").count() == 0, "the empty page explains the notebook"); c.close()
    c, p, _ = page(390, broken=True); check(p.get_by_role("alert").is_visible() and p.get_by_role("button", name="Try again").is_visible(), "a failure offers another try"); c.close(); b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
