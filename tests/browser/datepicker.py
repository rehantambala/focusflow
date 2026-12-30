"""The date picker in a real browser: typing, the grid's keys, limits, language, the narrow-screen sheet, both themes and both places it is used.
The API is answered from fixtures, so no server or model is needed. Serve the built client first (see render_screens.py), then:
    tests/browser/.venv/bin/python tests/browser/datepicker.py            # ENGINE=chromium (default) or webkit
"""
import datetime as dt, json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, ENGINE, OUT, fixtures, launch, user

TODAY = (dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))) - dt.timedelta(hours=4)).date()  # the study day, which opens at 04:00
dmy = lambda d: d.strftime("%d/%m/%Y")
# contrast of the selected day, the month title and a plain day, read from what the browser computed
CONTRAST = """() => {
  const rgb = s => s.match(/[\\d.]+/g).map(Number), lum = c => { const [r,g,b] = c.map(v => { v /= 255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }); return .2126*r + .7152*g + .0722*b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const pop = document.querySelector('.dp-pop'), ground = rgb(getComputedStyle(pop).backgroundColor).slice(0, 3);
  return [...pop.querySelectorAll('td[aria-selected="true"] button, td button:not([aria-disabled="true"]), .dp-title, th, .dp-quick button')].map(e => {
    const s = getComputedStyle(e), bg = rgb(s.backgroundColor); return ratio(rgb(s.color).slice(0, 3), bg.length < 4 || bg[3] > 0 ? bg.slice(0, 3) : ground); }).reduce((m, v) => Math.min(m, v), 99); }"""
failures = []
def check(ok, what):
    if not ok: failures.append(what)

with sync_playwright() as pw:
    b = launch(pw)
    for width, height in ((320, 640), (390, 844)):
        for evening in ("off", "on"):
            for place in ("setup", "settings"):
                tag = f"{ENGINE} {width} {place} evening={evening}"
                c = b.new_context(viewport={"width": width, "height": height}, has_touch=True, timezone_id="Asia/Kolkata", reduced_motion="reduce")
                who = user(40) if place == "settings" else {"name": "Rehan", "email": "s@example.com", "language": "English"}
                c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(who))});localStorage.setItem('ff.evening','{evening}')")
                c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort()); c.route("https://accounts.google.com/**", lambda r: r.abort())
                p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
                p.goto(BASE + ("#app/settings" if place == "settings" else "")); field = p.locator("#ed" if place == "settings" else "#d"); field.wait_for()
                check(p.locator('input[type="date"]').count() == 0, f"{tag}: a native date input remains")
                field.fill(dmy(TODAY + dt.timedelta(days=10)))
                button = p.get_by_role("button", name="Choose a date from the calendar"); button.focus(); p.keyboard.press("Enter")
                dialog = p.get_by_role("dialog", name="Choose a date"); dialog.wait_for()
                focused = lambda: p.evaluate("document.activeElement.getAttribute('data-d')")
                start = TODAY + dt.timedelta(days=10)
                check(focused() == start.isoformat(), f"{tag}: opening should focus the typed day, got {focused()}")
                for key, days in (("ArrowRight", 1), ("ArrowDown", 7), ("ArrowLeft", -1), ("ArrowUp", -7)):
                    before = dt.date.fromisoformat(focused()); p.keyboard.press(key); check(focused() == (before + dt.timedelta(days=days)).isoformat(), f"{tag}: {key}")
                p.keyboard.press("Home"); check(dt.date.fromisoformat(focused()).weekday() == 0 or focused() == TODAY.isoformat(), f"{tag}: Home")
                p.keyboard.press("End"); check(dt.date.fromisoformat(focused()).weekday() == 6, f"{tag}: End")
                month = focused()[:7]; p.keyboard.press("PageDown"); check(focused()[:7] != month, f"{tag}: PageDown"); p.keyboard.press("PageUp"); check(focused()[:7] == month, f"{tag}: PageUp")
                box = dialog.bounding_box()
                check(box["x"] >= -0.5 and box["x"] + box["width"] <= width + 0.5, f"{tag}: calendar is wider than the screen {box}")
                if width == 320: check(abs(box["y"] + box["height"] - height) < 2 and abs(box["width"] - width) < 2, f"{tag}: not a bottom sheet {box}")
                else: check(box["y"] + box["height"] < height + 700 and box["width"] <= 346, f"{tag}: not a popover {box}")
                small = p.evaluate("[...document.querySelectorAll('.dp-pop button')].filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 40; }).length")
                check(small == 0, f"{tag}: {small} small touch targets")
                check(p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), f"{tag}: sideways scroll")
                worst = p.evaluate(CONTRAST); check(worst >= 4.5, f"{tag}: contrast {worst:.2f}")
                if TODAY.day > 1: check(p.locator(f'[data-d="{TODAY.replace(day=1).isoformat()}"]').count() == 0 or p.locator(f'[data-d="{TODAY.replace(day=1).isoformat()}"]').get_attribute("aria-disabled") == "true", f"{tag}: a past day is allowed")
                p.screenshot(path=f"{OUT}/datepicker-{ENGINE}-{width}-{place}-{evening}.png")
                p.keyboard.press("Escape"); check(dialog.count() == 0 and p.evaluate("document.activeElement.id") == field.get_attribute("id"), f"{tag}: Escape and return of focus")
                button.click(); p.get_by_role("button", name="In 60 days").click()
                check(field.input_value() == dmy(TODAY + dt.timedelta(days=60)), f"{tag}: quick choice"); check(p.evaluate("document.activeElement.id") == field.get_attribute("id"), f"{tag}: focus after a choice")
                button.click(); p.locator('[data-d][tabindex="0"]').focus(); p.keyboard.press("ArrowRight"); p.keyboard.press("Enter")
                check(field.input_value() == dmy(TODAY + dt.timedelta(days=61)), f"{tag}: Enter selects")
                button.click(); p.locator(".dp-title").click(); p.locator(".dp-years button", has_text=str(TODAY.year + 2)).click(); check(str(TODAY.year + 2) in p.locator(".dp-title").inner_text(), f"{tag}: year list")
                p.keyboard.press("Escape")
                field.fill("31/02/2027"); field.blur(); check("day, month and year" in p.locator(".dp-error").inner_text(), f"{tag}: impossible date")
                field.fill("01/01/2020"); field.blur(); check("Choose a date from" in p.locator(".dp-error").inner_text(), f"{tag}: past date")
                if place == "setup":
                    p.locator("select").filter(has_text="Hindi").select_option(label="Hindi"); field.fill(""); button.click()
                    check(any("ऀ" <= ch <= "ॿ" for ch in p.locator(".dp-title").inner_text()), f"{tag}: Hindi month name"); p.keyboard.press("Escape")
                check(not errors, f"{tag}: {errors[:1]}")
                c.close()
    b.close()
print(f"{ENGINE}: {'all checks passed' if not failures else str(len(failures)) + ' failures'}")
for f in failures[:10]: print(" ", f[:200])
sys.exit(1 if failures else 0)
