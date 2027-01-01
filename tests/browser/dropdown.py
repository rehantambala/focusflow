"""The dropdown of the app in a real browser: every key, a press outside, what is saved, its place at two widths in both themes, and axe with the list open.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/dropdown.py"""
import json, sys, pathlib
from playwright.sync_api import sync_playwright
from render_screens import BASE, fixtures, launch, user
AXE = (pathlib.Path(__file__).parents[2] / "client/node_modules/axe-core/axe.min.js").read_text()
RUN = "async src => { (0, eval)(src); return (await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] })).violations.map(v => v.id + ' ' + v.nodes[0].target.join(' ')); }"
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
with sync_playwright() as pw:
    b = launch(pw)
    def page(width=1440, theme="off", setup=False, motion="reduce", height=844):
        me = user(); setup and me.pop("examDate"); c = b.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Kolkata", reduced_motion=motion, has_touch=width < 500); sent = []
        c.add_init_script(f"localStorage.getItem('ff.user')||localStorage.setItem('ff.user',{json.dumps(json.dumps(me))});localStorage.setItem('ff.evening','{theme}')")
        def api(r, q):
            path = q.url.split("/api")[1].split("?")[0]
            if q.method == "PATCH": sent.append((path, json.loads(q.post_data))); return r.fulfill(json={"user": me | sent[-1][1]} if path == "/me" else {"preferences": sent[-1][1]})
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + ("" if setup else "#app/settings")); p.get_by_role("combobox", name="Exam", exact=True).wait_for(); p.wait_for_timeout(400); return c, p, sent
    box = lambda p, name="Exam": p.get_by_role("combobox", name=name, exact=True)
    at = lambda p: p.evaluate("(() => { const f = document.activeElement, o = document.getElementById(f.getAttribute('aria-activedescendant')); return o && o.querySelector('span').firstChild.textContent; })()")
    opened = lambda p: p.get_by_role("listbox").count() == 1

    c, p, sent = page(); e = box(p); e.focus(); check(e.get_attribute("aria-expanded") == "false" and "GATE" in e.inner_text(), "closed, it shows the value")
    for k in ("Enter", " ", "ArrowDown", "ArrowUp"): p.keyboard.press(k); check(opened(p) and at(p) == "GATE" and e.get_attribute("aria-expanded") == "true", f"{k!r} opens it on the chosen option"); p.keyboard.press("Escape"); check(not opened(p) and p.evaluate("document.activeElement.getAttribute('role')") == "combobox", f"Escape closes it after {k!r}, with the focus on the field")
    p.keyboard.press("Enter"); moves = [("ArrowDown", "JEE"), ("ArrowDown", "NEET"), ("ArrowUp", "JEE"), ("Home", "University semester"), ("End", "Other"), ("n", "NEET")]
    for k, want in moves: p.keyboard.press(k); check(at(p) == want, f"{k} leads to {want}: {at(p)}")
    sel = lambda: p.get_by_role("option", selected=True); check(sel().count() == 1 and "GATE" in sel().inner_text() and sel().locator("svg").count() == 1 and sel().locator(".hl").count() == 1, "the chosen one keeps its mark and its tick"); check(p.evaluate("(() => { const a = getComputedStyle(document.querySelector('.sel-l [data-at]')); return a.borderLeftWidth === '8px' && a.textDecorationLine === 'underline'; })()"), "the one under the keyboard has a bar and a line, not a colour alone")
    p.keyboard.press("Escape"); check("GATE" in e.inner_text(), "Escape changes nothing"); p.keyboard.press("Enter"); p.keyboard.press("End"); p.keyboard.press("Tab"); check(not opened(p) and "GATE" in e.inner_text() and p.evaluate("document.activeElement.getAttribute('role')") != "combobox", "Tab closes it, changes nothing and moves on")
    e.click(); check(opened(p), "a press opens it"); p.mouse.click(5, 400); check(not opened(p) and "GATE" in e.inner_text(), "a press outside closes it"); e.click(); e.click(); check(not opened(p), "a second press closes it")
    e.focus(); p.keyboard.press("Enter"); p.keyboard.press("n"); p.keyboard.press("Enter"); check("NEET" in e.inner_text() and not opened(p) and not sent, "Enter chooses; the exam still waits for its button"); p.get_by_role("button", name="Save exam").click(); p.wait_for_timeout(200); check(sent and sent[-1][0] == "/me" and sent[-1][1]["exam"] == "NEET" and set(sent[-1][1]) == {"exam", "examDate", "timezone"}, f"Settings saves as before: {sent}")
    n = box(p, "Daily goal"); n.click(); p.get_by_role("option", name="30 minutes").click(); p.wait_for_timeout(200); check(sent[-1] == ("/me/preferences", {"dailyGoalMinutes": 30}), "a number is sent as a number"); check(p.get_by_role("listbox").count() == 0, "one list at a time")
    e.click(); words = [x.replace("\n", " ") for x in p.get_by_role("option").all_inner_texts()]; check("No fixed pattern" in words[0] and "No fixed pattern" in words[4] and "+4 right, −1 wrong." in words[2] and "1/3" in words[1] and "Provisional." in words[3], f"second lines: {words}"); p.keyboard.press("Escape"); n.click(); check(p.locator(".sel-l small").count() == 0, "the others have one line"); c.close()
    c, p, sent = page(setup=True); box(p).click(); p.get_by_role("option", name="JEE").click(); box(p, "Explanations in").click(); p.get_by_role("option", name="Telugu").click(); p.locator("#d").fill("05/03/2028"); p.get_by_role("button", name="Plan backwards from this date").click(); p.wait_for_timeout(300); check(sent and sent[-1][1]["exam"] == "JEE" and sent[-1][1]["language"] == "Telugu" and set(sent[-1][1]) == {"exam", "examDate", "language", "timezone"}, f"sign-up saves as before: {sent}"); c.close()
    for width in (390, 1440):
        for theme in ("off", "on"):
            for setup in (False, True):
                c, p, _ = page(width, theme, setup); name = f"{width} {theme} {'set-up' if setup else 'settings'}"
                for label in ("Exam", "Explanations in") if setup else ("Exam", "Explanations in", "Rest day", "Motion"):
                    e = box(p, label); e.scroll_into_view_if_needed(); e.click(); p.wait_for_timeout(80)
                    g = p.evaluate("(() => { const l = document.querySelector('.sel-l'), r = l.getBoundingClientRect(), f = document.activeElement.getBoundingClientRect(), n = document.querySelector('.nbar').getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + 12); return { in: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1, bar: r.top >= n.bottom - 1, wide: Math.abs(r.width - f.width) < 2, by: Math.min(Math.abs(r.top - f.bottom), Math.abs(f.top - r.bottom)) < 10, seen: l.contains(top), rows: [...l.children].every(x => x.getBoundingClientRect().height >= 44), page: document.documentElement.scrollWidth <= innerWidth }; })()")
                    check(all(g.values()), f"{name}, {label}: {g}")
                    if label == "Exam": bad = p.evaluate(RUN, AXE); check(not bad, f"{name}: axe with the list open: {bad}"); p.screenshot(path=f"sel-{width}-{theme}-{int(setup)}.png") if "--shots" in sys.argv else None
                    p.keyboard.press("Escape")
                c.close()
    c, p, _ = page(390, height=420); e = box(p); e.click(); p.wait_for_timeout(100); check(p.evaluate("(() => { const l = document.querySelector('.sel-l'); return l.scrollHeight > l.clientHeight && l.getBoundingClientRect().bottom <= innerHeight; })()"), "a long list scrolls inside itself"); p.keyboard.press("End"); p.wait_for_timeout(100); check(p.evaluate("(() => { const l = document.querySelector('.sel-l').getBoundingClientRect(), o = document.querySelector('.sel-l [data-at]').getBoundingClientRect(); return o.bottom <= l.bottom + 1; })()"), "the option reached is in view"); c.close()
    for motion, some in (("no-preference", True), ("reduce", False)): c, p, _ = page(motion=motion); box(p).click(); got = p.evaluate("document.querySelector('.sel-w').getAnimations({ subtree: true }).length"); check((got > 0) == some, f"{motion}: {got} things move"); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
