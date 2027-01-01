"""Browser check: Learn shows the mind map openly. Forty long titles are drawn as branches on a wide screen and as an indented list at 390 px, and nothing is cut.

    python3 tests/browser/mindmap.py          # ENGINE, BASE and CHROME as in render_screens.py; OUT for the pictures
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/mindmap"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
LONG = "the second law for a closed system that exchanges heat with surroundings at a constant temperature"
title = lambda n: f"{n} {LONG}" if n.endswith("1") else f"{n} Entropy"
TREE = [{"title": title(f"{a}"), "children": [{"title": title(f"{a}.{b}"), "children": [{"title": title(f"{a}.{b}.{c}"), "children": []} for c in range(2)]} for b in range(3)]} for a in range(4)]
DECK = {"_id": "d1", "title": "Thermodynamics, chapters one to four, with the worked examples.pdf", "status": "ready", "summary": "A summary.", "cards": [], "mcqs": [], "outline": [{"heading": "First law", "points": ["Energy is kept."]}, {"heading": "Second law", "points": []}]}
# Every title lies inside the page and shows all its text, and no two titles lie over each other.
MEASURE = """() => { const box = [...document.querySelectorAll('.map-n,.map-t')].map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; });
  return { n: box.length, cut: box.filter(x => x.cut || x.l < 0 || x.r > innerWidth || x.b <= x.t).length, over: box.filter((x, i) => box.some((y, k) => k > i && x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1)).length, wide: document.documentElement.scrollWidth > innerWidth,
    columns: new Set(box.map(x => Math.round(x.l))).size, line: getComputedStyle(document.querySelector('.map>ul>li'), '::before').content !== 'none' }; }"""

with sync_playwright() as pw:
    b = rs.launch(pw)
    for theme in ("off", "on"):
        for width in (1440, 1280, 1000, 390):
            name = f"{'evening' if theme == 'on' else 'day'}-{width}"; c = b.new_context(viewport={"width": width, "height": 900}, timezone_id="Asia/Kolkata")
            c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(rs.user()))});localStorage.setItem('ff.evening','{theme}');")
            deck = {**DECK, "tree": TREE}
            c.route("**/api/**", lambda route, req: route.fulfill(status=200, content_type="application/json", body=json.dumps([deck])) if req.url.split("?")[0].endswith("/api/decks") else rs.fixtures(route, req)); c.route("**/socket.io/**", lambda r: r.abort())
            p = c.new_page(); p.goto(rs.BASE + "#app/learn"); p.locator(".map").wait_for(); p.wait_for_timeout(300); m = p.evaluate(MEASURE)
            check(p.locator(".map-n").first.is_visible() and m["n"] == 41, f"{name}: the title and forty nodes are shown without opening anything ({m['n']})")
            check(not m["cut"] and not m["over"] and not m["wide"], f"{name}: nothing is cut, covered or wider than the page {m}")
            check(m["columns"] == 4 and m["line"] == (width >= 1000), f"{name}: four levels, drawn with branches only where they fit")
            p.locator(".map-w").screenshot(path=f"{OUT}/{name}.png")
            deck.pop("tree"); p.reload(); p.locator(".map-w").wait_for(); text = p.locator(".map-w").inner_text()
            check("No mind map was made for this material." in text and "Second law" in text and p.locator(".map").count() == 0, f"{name}: without a tree the page says so and shows the outline"); c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll mind map checks passed")
sys.exit(1 if FAILED else 0)
