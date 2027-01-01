"""Handwritten notes in a real browser: the choice at upload, what it costs, and "Check what we read" at three widths in both themes.

    tests/browser/.venv/bin/python tests/browser/checking.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import io, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/checking"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
PAGE = ('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100"><rect width="800" height="1100" fill="#fff"/><g font-family="Bradley Hand,cursive" font-size="40" fill="#123">'
        '<text x="60" y="120">Normal forms</text><text x="60" y="220">1NF: every value is atomic</text><text x="60" y="300">Look-up in an index: O(log n)</text></g></svg>')
TEXT = {1: "Normal forms\n1NF: every value is atomic\nLook-up in an index: $O(\\log n)$", 2: "", 3: "Second normal form"}

with sync_playwright() as pw:
    b = rs.launch(pw)
    for width in (390, 768, 1440):
        for theme in ("off", "on"):
            name = f"{width}-{'evening' if theme == 'on' else 'day'}"; c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata", has_touch=width < 800); done, puts, posts, ups = {1: False, 2: False, 3: False}, [], [], []
            c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
            decks = [rs.DECKS[0] | {"_id": "c1", "title": "Databases.pdf", "status": "check", "handwritten": True, "cards": [], "mcqs": []}, rs.DECKS[0] | {"_id": "c2", "title": "Scan.png", "status": "confirm", "handwritten": True, "ask": {"calls": 5, "without": 4}, "cards": [], "mcqs": []}]
            def api(route, req):
                path = req.url.split("/api", 1)[1].split("?")[0]; j = lambda d, s=200: route.fulfill(status=s, content_type="application/json", body=json.dumps(d))
                if path == "/upload": ups.append(req.post_data_buffer or b""); return j({"id": "c9"}, 202)
                if path == "/decks" and req.method == "GET": return j(decks)
                if path.endswith("/picture"): return route.fulfill(status=200, content_type="image/svg+xml", body=PAGE) if "/pages/3/" not in path else j({"error": "no"}, 502)
                if "/pages/" in path: k = int(path.rsplit("/", 1)[1]); return j({"n": k, "unit": "page", "text": TEXT[k]})
                if path == "/decks/c2/every": posts.append(json.loads(req.post_data)); return j({"id": "c2"}, 202)
                if path == "/decks/c1/check":
                    if req.method == "PUT": body = json.loads(req.post_data); puts.append(body); done[body["page"]] = True; return j({"ok": True})
                    if req.method == "POST": posts.append("cards"); return j({"id": "c1"}, 202)
                    return j({"title": "Databases.pdf", "unit": "page", "pages": [{"n": k, "checked": v, "problem": "dark" if k == 2 else None} for k, v in done.items()]})
                return rs.fixtures(route, req)
            c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
            fits = lambda where: check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name}: {where} is no wider than the page")
            p.goto(rs.BASE + "#app/materials"); p.get_by_role("link", name="Check what we read").wait_for(); p.wait_for_timeout(500); fits("Materials"); p.screenshot(path=f"{OUT}/{name}-materials.png", full_page=True)
            p.get_by_label("These are handwritten notes").check(); p.locator("input[type=file]").set_input_files({"name": "page.png", "mimeType": "image/png", "buffer": b"\x89PNG\r\n\x1a\n0"}); p.wait_for_timeout(300)
            check(len(ups) == 1 and b'name="handwritten"' in ups[0], f"{name}: the choice is sent with a picture")
            p.get_by_role("button", name="Read with the model").click(); p.wait_for_timeout(200); check({"every": True} in posts, f"{name}: the cost question is answered")
            p.get_by_role("link", name="Check what we read").click(); box = p.get_by_label("The text of this page"); box.wait_for(); p.wait_for_timeout(1300); fits("the check"); p.screenshot(path=f"{OUT}/{name}-check.png", full_page=True)
            check(p.locator(".pc img").evaluate("e => e.naturalWidth > 0") and "O(\\log n)" in box.input_value(), f"{name}: the page stands beside its text")
            box.fill(TEXT[1] + "\n2NF"); p.get_by_role("button", name="Use this text").click(); p.get_by_text("the picture is too dark").wait_for(); check(puts[-1] == {"page": 1, "text": TEXT[1] + "\n2NF"}, f"{name}: the corrected text is sent"); check(p.evaluate("document.activeElement.textContent") == "Page 2 of 3", f"{name}: the next page takes the focus")
            p.wait_for_timeout(400); p.screenshot(path=f"{OUT}/{name}-dark.png", full_page=True); p.get_by_label("The text of this page").fill("Half a sent"); p.get_by_role("link", name="Leave and return later").click(); p.get_by_role("heading", name="Hand over your notes").wait_for(); p.wait_for_timeout(1300)
            p.get_by_role("link", name="Check what we read").click(); p.wait_for_timeout(1500); check(p.get_by_text("Page 2 of 3").count() == 1 and p.get_by_label("The text of this page").input_value() == "Half a sent", f"{name}: leaving and returning keeps the place and the words")
            p.get_by_role("button", name="Use this text").click(); p.get_by_text("could not be shown").wait_for(); check(p.get_by_text("This is the last page").count() == 1, f"{name}: a page whose picture is missing can still be corrected"); p.get_by_role("button", name="Use this text").click()
            p.get_by_role("heading", name="Hand over your notes").wait_for(); check(posts[-1] == "cards" and len(puts) == 3, f"{name}: after the last page the cards are asked for"); check(not errors, f"{name}: no script error {errors[:1]}"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll checking checks passed")
sys.exit(1 if FAILED else 0)
