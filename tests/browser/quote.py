"""The quotation panel: it shifts nothing, text stays the largest element, portraits appear once seven entries have one,
and reduced motion is still. Portraits are stood in for by plain colour images; nothing is written to the repository.
Run a dev server with no API behind it, for example `cd client && npx vite --port 5180`.
Then:  BASE=http://localhost:5180 tests/browser/.venv/bin/python tests/browser/quote.py"""
import json, os, pathlib, sys
from playwright.sync_api import sync_playwright

BASE = os.getenv("BASE", "http://localhost:5180")
QUOTES = json.loads((pathlib.Path(__file__).parents[2] / "client/src/data/quotes.json").read_text())
SHOWN = [dict(q, portrait=f"{q['slug']}.webp", credit="Fixture", licence="CC0", pageUrl="https://example.org") for q in QUOTES]
FIXTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="#806040"/></svg>'
WATCH = """window.cls = 0; window.lcp = null;
new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput && (e.sources || []).some(x => x.node && (x.node.nodeType === 1 ? x.node : x.node.parentElement).closest('.land-q'))) window.cls += e.value; })).observe({type: 'layout-shift', buffered: true});
new PerformanceObserver(l => l.getEntries().forEach(e => { window.lcp = e.element && e.element.tagName; })).observe({type: 'largest-contentful-paint', buffered: true});"""
failed = []


def check(name, ok, got=""):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {got}"))
    ok or failed.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch()
    for portraits in (False, True):
        for width, height in ((1280, 800), (390, 844)):
            for motion in ("no-preference", "reduce"):
                page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion=motion)
                page.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
                page.route("**/authors/**", lambda r: r.fulfill(content_type="image/svg+xml", body=FIXTURE))
                if portraits:
                    page.route("**/data/quotes.json*", lambda r: r.fulfill(content_type="text/javascript", body="export default " + json.dumps(SHOWN)))
                page.add_init_script(WATCH)
                page.goto(BASE)
                page.wait_for_selector(".qp blockquote")
                page.wait_for_timeout(3000)
                label = f"{'portrait' if portraits else 'drawing'} {width}px {motion}"
                check(label + ": no layout shift from the quotation panel", page.evaluate("window.cls") < 0.005, page.evaluate("window.cls"))
                check(label + ": portrait shown only when supplied", page.locator(".pt img").count() == (1 if portraits else 0), page.locator(".pt img").count())
                if portraits:
                    alt = page.locator(".pt img").get_attribute("alt")
                    check(label + ": alt names the author", alt.startswith("Portrait of "), alt)
                    check(label + ": caption gives credit and licence", "Portrait: Fixture, CC0." in page.locator(".qp").inner_text())
                    check(label + ": largest element is text, not the portrait", page.evaluate("window.lcp") in ("H1", "P"), page.evaluate("window.lcp"))
                if motion == "reduce":
                    moving = page.evaluate("document.getAnimations().filter(a => a.playState === 'running' && a.effect.target.closest('.qp')).length")
                    check(label + ": nothing moves", moving == 0, moving)
                check(label + ": no sideways scroll", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
                if motion == "no-preference":
                    page.screenshot(path=f"{os.getenv('SHOTS', '/tmp')}/quote-{'p' if portraits else 'd'}-{width}.png")
                page.close()
    browser.close()
sys.exit(1 if failed else 0)
