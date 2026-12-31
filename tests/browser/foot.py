"""The foot of the landing page: the drawn figure stands behind the edge of the footer at 1400, 1180 and 390 px, with motion and without.

    tests/browser/.venv/bin/python tests/browser/foot.py          # BASE as in render_screens.py; OUT for the pictures
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import render_screens as rs
from playwright.sync_api import sync_playwright

FAILED = []; OUT = os.getenv("OUT", "tests/browser/shots/foot"); os.makedirs(OUT, exist_ok=True)
def check(ok, what): print(("PASS " if ok else "FAIL ") + what); (not ok) and FAILED.append(what)
LOOK = """() => { const box = s => document.querySelector(s).getBoundingClientRect(), f = box('.foot'), g = box('.gate'), coat = box('.gate-f .bd [data-p=lean]'), x = coat.left + coat.width / 2;
  const top = document.elementFromPoint(Math.min(innerWidth - 2, x), f.top + 6), title = box('.foot .brand');
  return { past: coat.bottom - f.top, clip: g.bottom - f.top, covered: !!top?.closest('.foot'), clear: title.top - f.top, wide: document.documentElement.scrollWidth - innerWidth, end: Math.round(f.bottom - innerHeight) }; }"""
with sync_playwright() as pw:
    b = rs.launch(pw)
    for w, h in ((1400, 900), (1180, 820), (390, 844)):
        for motion in ("no-preference", "reduce"):
            c = b.new_context(viewport={"width": w, "height": h}, reduced_motion=motion); c.add_init_script("try { sessionStorage.setItem('ff-intro', '1') } catch {}"); c.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
            c.route("https://accounts.google.com/**", lambda r: r.abort()); p = c.new_page(); p.goto(rs.BASE); p.wait_for_timeout(900); p.evaluate("scrollTo({ top: 1e6, behavior: 'instant' })"); p.wait_for_timeout(1300); x = p.evaluate(LOOK); name = f"{w} px{', reduced motion' if motion == 'reduce' else ''}"
            check(x["past"] > 0 and x["clip"] > 0, f"{name}: the drawing goes on under the footer ({x['past']:.0f} px of the figure, {x['clip']:.0f} px of the page)"); check(x["covered"], f"{name}: the footer lies over it"); check(x["clear"] >= 16 and x["wide"] <= 0 and x["end"] <= 1, f"{name}: the name is clear of the edge, and nothing is wider than the page")
            if motion != "reduce": p.screenshot(path=f"{OUT}/{w}.png")
            c.close()
    b.close()
print(f"\n{len(FAILED)} failed" if FAILED else "\nAll footer checks passed")
sys.exit(1 if FAILED else 0)
