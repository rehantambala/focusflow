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
    c, p, sent = page(); check(p.locator(".ne").count() == 4, "every entry is listed"); check(p.locator("main h1 .sr").text_content() == "Notebook", "the title is one word to a screen reader")
    check(p.locator(".ne a.lk").count() == 3, "a cleared entry has no Redo now"); check("Back: today" in p.locator(".ne").first.inner_text() and "Back: tomorrow" in p.locator(".ne").nth(1).inner_text(), "the return days are in words")
    f = p.get_by_role("group", name="Filter by cause").get_by_role("button"); check([f.nth(i).get_attribute("aria-pressed") for i in range(5)] == ["true"] + ["false"] * 4, "one filter is pressed")
    f.nth(2).focus(); p.keyboard.press("Enter"); check(p.locator(".ne").count() == 1 and f.nth(2).get_attribute("aria-pressed") == "true" and p.locator("main [role=status]").inner_text() == "1 entry shown", "the filter works by keyboard and is announced")
    f.nth(4).click(); check(p.get_by_text("No entry has this cause.").is_visible(), "a cause with no entry says so"); f.nth(0).click()
    # one entry is redone wrongly, by keyboard; a session under way elsewhere is left alone
    p.evaluate("localStorage.setItem('ff.session','{\"kept\":1}')"); p.locator(".ne a.lk").first.focus(); p.keyboard.press("Enter"); p.locator(".pr .op").first.wait_for(); p.locator(".pr section .op").nth(1).click(); p.keyboard.press("3"); p.locator(".sure .tk").click(); p.locator(".vb").wait_for(); p.wait_for_timeout(100)
    tries = [x for x in sent if "/attempt" in x[0]]; check(len(tries) == 1 and tries[0][0] == f"/mistakes/{MISTAKES[0]['id']}/attempt" and tries[0][1]["correct"] is False and tries[0][1]["id"], f"the redo is posted once: {tries}")
    p.get_by_role("button", name="Save and exit session").click(); p.locator(".ne").first.wait_for(); check(p.evaluate("localStorage.getItem('ff.session')") == '{"kept":1}' and p.evaluate("localStorage.getItem('ff.redo')") is None, "the ordinary session is untouched and the redo is finished"); c.close()
    c, p, sent = page(fail=True); p.get_by_role("link", name="Redo the 3 open mistakes").click(); p.locator(".pr .op").first.wait_for(); check(p.locator(".strip i").count() == 3, "all open entries are in the session"); p.locator(".pr section .op").first.click(); p.locator(".sure .op").first.click(); p.locator(".sure .tk").click()
    p.get_by_role("alert").wait_for(); p.get_by_role("button", name="Try again").click(); p.wait_for_timeout(150); check(len({x[1]["id"] for x in sent if "/attempt" in x[0]}) == 1, "a second try carries the same id"); c.close()
    c, p, _ = page(390, notebook([])); check(p.get_by_text("Wrong answers appear here automatically").is_visible() and p.locator(".flt, .stats").count() == 0, "the empty page explains the notebook"); c.close()
    c, p, _ = page(390, broken=True); check(p.get_by_role("alert").is_visible() and p.get_by_role("button", name="Try again").is_visible(), "a failure offers another try"); c.close(); b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
