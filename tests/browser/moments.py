"""Video moments in a real browser: "Watch this part" on a card and in the mistake book, none for older uploads, and pasted notes for a video without captions.

    tests/browser/.venv/bin/python tests/browser/moments.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/moments"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
SRC = {"material": "d1", "unit": "part", "page": 1, "quote": "no pre-emption", "video": "abcdefghijk", "at": 245}
OLD = {k: v for k, v in SRC.items() if k not in ("video", "at")}

with sync_playwright() as pw:
    b = rs.launch(pw)
    for width in (390, 768, 1440):
        for theme in ("off", "on"):
            name = f"{width}-{'evening' if theme == 'on' else 'day'}"; c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata"); sent, gone = [], []
            c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
            def api(route, req):
                path = req.url.split("/api", 1)[1].split("?")[0]; j = lambda d, s=200: route.fulfill(status=s, content_type="application/json", body=json.dumps(d))
                if path == "/session": return j({**rs.SESSION, "recall": [rs.SESSION["recall"][0] | {"src": SRC}, rs.SESSION["recall"][-1] | {"src": OLD}], "mixed": []})
                if path == "/mistakes" and req.method == "GET": return j(rs.notebook([rs.MISTAKES[0] | {"due": False, "src": SRC}]))
                if path == "/decks" and req.method == "GET": return j([] if gone else [rs.DECKS[0] | {"_id": "v1", "title": "https://youtu.be/abcdefghijk", "status": "failed", "failure": {"cause": "no_captions", "error": "x"}, "cards": [], "mcqs": [], "coverage": None, "progress": None}])
                if path == "/upload": sent.append(req.post_data or ""); return j({"id": "n1"}, 202)
                if path == "/decks/v1" and req.method == "DELETE": gone.append(1); return j({"deleted": True})
                if path == "/review": return j({"due": rs.NOW.isoformat(), "confidentError": False})
                return rs.fixtures(route, req)
            c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page()
            fits = lambda where: check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name}: {where} is no wider than the page")
            p.goto(rs.BASE + "#app/session?new=1&minutes=25&mode=both"); p.locator(".sure").first.click(); a = p.get_by_role("link", name="Watch this part"); a.wait_for(); p.wait_for_timeout(500)
            check(a.get_attribute("href") == "https://www.youtube.com/watch?v=abcdefghijk&t=245s" and a.get_attribute("target") == "_blank" and a.get_attribute("rel") == "noopener noreferrer", f"{name}: the link opens the second in a new tab"); check(a.bounding_box()["height"] >= 44, f"{name}: the link is large enough to press"); fits("the card"); p.screenshot(path=f"{OUT}/{name}-card.png", full_page=True)
            p.locator(".sure").nth(2).click(); p.wait_for_timeout(600); p.locator(".sure").first.click(); p.wait_for_timeout(500); check(p.get_by_text("From part 1").count() == 1 and p.get_by_role("link", name="Watch this part").count() == 0, f"{name}: an older upload shows no link")
            p.goto(rs.BASE + "#app/notebook"); p.get_by_role("button", name="turn over").click(); p.get_by_role("link", name="Watch this part").wait_for(); p.wait_for_timeout(1600); fits("the mistake book"); p.screenshot(path=f"{OUT}/{name}-book.png", full_page=True)
            p.goto(rs.BASE + "#app/materials"); box = p.get_by_label("Your notes on this video"); box.wait_for(); check(p.get_by_text("This video has no captions").count() == 1, f"{name}: a video without captions says so"); p.wait_for_timeout(500); fits("Materials"); p.screenshot(path=f"{OUT}/{name}-paste.png", full_page=True)
            box.fill("Entropy " * 40); p.get_by_role("button", name="Make cards from these notes").click(); box.wait_for(state="detached"); check(len(sent) == 1 and 'name="text"' in sent[0] and gone == [1], f"{name}: the pasted notes are sent and the empty upload goes"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll moment checks passed")
sys.exit(1 if FAILED else 0)
