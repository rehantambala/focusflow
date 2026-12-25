"""Checks the ticket button in a real browser: the stub tears under a held press and settles on release, and the arrow moves on keyboard focus.

    cd client && npm run build && cd dist && python3 -m http.server 4173 --bind 127.0.0.1 &
    ENGINE=chromium python3 tests/browser/press.py [desktop|phone]

Settings (environment): BASE, ENGINE and OUT, as in render_screens.py. Uses the same fixtures.
"""
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_screens import BASE, ENGINE, fixtures, launch, user

MATRIX = "el => getComputedStyle(el).transform"


def main(mode):
    W, H = (390, 844) if mode == "phone" else (1440, 900)
    bad = []

    def check(ok, what):
        print(("PASS " if ok else "FAIL ") + what)
        if not ok:
            bad.append(what)

    with sync_playwright() as pw:
        b = launch(pw)
        c = b.new_context(viewport={"width": W, "height": H}, is_mobile=(mode == "phone" and ENGINE != "firefox"), has_touch=(mode == "phone"), timezone_id="Asia/Kolkata")
        c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))});localStorage.setItem('ff.evening','off');")
        c.route("**/api/**", fixtures)
        c.route("**/socket.io/**", lambda r: r.abort())
        p = c.new_page()
        p.goto(BASE + "#app/today")
        p.wait_for_selector(".tk", timeout=8000)
        p.wait_for_timeout(900)
        tk = p.locator(".tk").first
        tk.scroll_into_view_if_needed()  # on a phone the week comes first
        stub = tk.locator(".st")
        check(stub.evaluate(MATRIX) == "none", "at rest the stub is not moved")
        box = tk.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        p.mouse.move(x, y)
        p.mouse.down()
        p.wait_for_timeout(400)
        held = stub.evaluate(MATRIX)
        check(held != "none" and held.startswith("matrix"), f"a held press moves the stub ({held})")
        p.mouse.move(x, box["y"] + box["height"] + 120)  # leave the button before releasing, so nothing is activated
        p.mouse.up()
        p.wait_for_timeout(500)
        after = stub.evaluate(MATRIX)
        check(after == "none" or after.startswith("matrix(1, 0, 0, 1, 0, 0)"), "after release the stub settles back")
        tk.focus()
        p.keyboard.press("Tab")
        p.keyboard.press("Shift+Tab")
        p.wait_for_timeout(400)
        arrow = tk.locator(".st svg").evaluate(MATRIX)
        if ENGINE == "webkit":  # Safari's engine does not Tab to links unless a setting is changed, so keyboard focus cannot be reached here
            print("SKIP the arrow on keyboard focus (WebKit does not Tab to links by default)")
        else:
            check(arrow.startswith("matrix(1, 0, 0, 1, 4"), f"the arrow moves on keyboard focus ({arrow})")
        b.close()
    print("All press checks passed." if not bad else f"{len(bad)} press check(s) failed.")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "desktop")
