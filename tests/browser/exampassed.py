"""Today after the exam date: the next date is saved in place, the due cards open, and figures with no data are left out.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/exampassed.py [folder for screenshots]"""
import datetime as dt, json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, T, fixtures, launch, user
failures, ran, out = [], 0, sys.argv[1] if len(sys.argv) > 1 else None
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(answer=fixtures, width=1440, theme="off", lang="English"):
        c = b.new_context(viewport={"width": width, "height": 800 if width < 760 else 900}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); sent = []
        c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(user(-5, lang)))});localStorage.setItem('ff.evening','{theme}')}}")
        def api(r, q):
            sent.append((q.method, q.url.split("/api")[1], json.loads(q.post_data or "{}"))); return answer(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/today"); p.locator("#nd").wait_for(); return c, p, sent
    c, p, sent = page(); p.locator(".tasks").wait_for(); p.evaluate("window.kept = 1")
    p.get_by_role("button", name="Save", exact=True).click(); check(p.get_by_role("alert").inner_text().endswith("Choose your exam date.") and not any(m == "PATCH" for m, *_ in sent), "no date: said, and nothing is sent")
    day = T + dt.timedelta(days=40); p.locator("#nd").fill(day.strftime("%d/%m/%Y")); p.keyboard.press("Enter"); p.locator("main h1", has_text="40").wait_for()
    patch = [x for x in sent if x[0] == "PATCH"]; check(len(patch) == 1 and patch[0][1] == "/me" and patch[0][2]["examDate"] == day.isoformat(), f"the date goes to the settings route once: {patch}")
    check(p.evaluate("window.kept") == 1, "the plan is shown without a reload"); check("40" in p.locator("main h1").inner_text(), "the page counts the days to the new date"); check(p.evaluate("document.activeElement.tagName") == "H1", "the focus moves to the heading of the page"); c.close()
    c, p, sent = page(); p.get_by_role("link", name="Keep revising").click(); p.locator(".sheet").wait_for(); check(any("mode=recall" in u for _, u, _ in sent) and p.evaluate("location.hash").endswith("mode=recall"), "the due cards open"); c.close()
    def bare(r, q):
        if "/api/session" in q.url: return r.fulfill(json={"recall": [], "mixed": [], "dueCount": 0, "returning": 0, "minutes": 1})
        if "/api/analysis" in q.url: return r.fulfill(json={"syllabus": None, "subjects": [], "units": [], "other": [], "weak": []})
        return fixtures(r, q)
    c, p, _ = page(bare); p.wait_for_timeout(600); check(p.locator(".stats").count() == 0 and p.locator(".tasks").count() == 0 and p.get_by_text("Loading…").count() == 0, "no data: no figures"); c.close()
    broken = lambda r, q: r.fulfill(status=500, json={"error": "Something went wrong on the server. Try again."}) if "/api/analysis" in q.url else fixtures(r, q)
    c, p, _ = page(broken); p.get_by_role("alert").wait_for(); check(p.locator("#nd").is_visible() and p.get_by_role("button", name="Try again").is_visible(), "figures that fail leave the date field in place"); c.close()
    for width in (360, 1440):
        for theme in ("off", "on"):
            for lang in ("English", "Hindi", "Telugu"):
                c, p, _ = page(width=width, theme=theme, lang=lang); p.locator(".tasks").wait_for(); p.wait_for_timeout(150); at = f"{width} {theme} {lang}"
                check(not p.evaluate("document.documentElement.scrollWidth > innerWidth"), f"{at}: no sideways scroll"); check(p.locator("main").evaluate("e => e.getBoundingClientRect().bottom + 90 >= innerHeight"), f"{at}: the page is filled")
                check(p.get_by_role("button").and_(p.locator("form .tk")).evaluate("e => { const seen = x => { for (; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') return c; } }; return seen(e) !== seen(e.parentElement); }"), f"{at}: Save stands out from the page")
                if out: p.screenshot(path=f"{out}/passed-{width}-{theme}-{lang}.png", full_page=True)
                p.locator(".dp-open").click(); p.locator(".dp-pop").wait_for()
                check(p.evaluate("(() => { const r = document.querySelector('.dp-pop').getBoundingClientRect(), x = Math.min(innerWidth - 2, r.right - 6), y = Math.min(innerHeight - 100, r.bottom - 10); return !!document.elementFromPoint(x, y)?.closest('.dp'); })()"), f"{at}: the calendar lies over the page")
                if out and lang == "English": p.screenshot(path=f"{out}/calendar-{width}-{theme}.png")
                c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
