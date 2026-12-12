"""The width passed to Google's button follows the sign-in form: on load, after a resize and after a theme change.
Google's script is replaced by a stand-in that records each call, so nothing is sent to Google and nobody signs in.
Start a client with a dummy ID first:  cd client && VITE_GOOGLE_CLIENT_ID=stand-in npx vite --port 5180
Then:  BASE=http://localhost:5180 tests/browser/.venv/bin/python tests/browser/google_button.py"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = os.getenv("BASE", "http://localhost:5180")
STUB = """window.drawn = []; window.google = { accounts: { id: { initialize() {}, renderButton(el, o) {
  window.drawn.push(o.width); const b = document.createElement('div'); b.id = 'gbtn'; b.style.cssText = `width:${o.width}px;height:${o.width > 350 ? 44 : 36}px`; el.appendChild(b); } } } };"""
failed = []


def check(name, ok, note=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}{'  (' + str(note) + ')' if note != '' else ''}")
    if not ok:
        failed.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.route("**/api/**", lambda r: r.fulfill(status=401, json={"error": "Sign in to continue."}))
    page.route("https://accounts.google.com/**", lambda r: r.fulfill(content_type="text/javascript", body=STUB))
    page.add_init_script("window.notices = []; addEventListener('error', e => window.notices.push(String(e.message)));")
    page.goto(BASE)
    page.wait_for_selector("#gbtn")
    state = lambda: page.evaluate("""() => ({ drawn: window.drawn, box: document.querySelector('#gbtn').parentElement.clientWidth,
        form: document.querySelector('form.signin').clientWidth, buttons: document.querySelectorAll('#gbtn').length,
        fits: document.querySelector('#gbtn').offsetWidth <= document.querySelector('form.signin').clientWidth })""")
    wide = state()
    check("desktop: the width is the form's, at most 400", wide["drawn"][-1] == min(400, wide["form"]), f"form {wide['form']}, passed {wide['drawn'][-1]}")
    page.set_viewport_size({"width": 340, "height": 800})
    page.wait_for_timeout(300)
    narrow = state()
    check("narrower window: drawn again at the new width", narrow["drawn"][-1] == min(400, narrow["form"]) < wide["drawn"][-1], f"form {narrow['form']}, passed {narrow['drawn'][-1]}")
    check("one button, inside the form", narrow["buttons"] == 1 and narrow["fits"])
    before = len(narrow["drawn"])
    page.evaluate("document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'evening' ? 'day' : 'evening'")
    page.wait_for_timeout(200)
    after = state()
    check("theme change: drawn again", len(after["drawn"]) == before + 1 and after["buttons"] == 1, after["drawn"])
    page.set_viewport_size({"width": 1280, "height": 900})
    page.wait_for_timeout(300)
    check("wide again: back to the desktop width", state()["drawn"][-1] == wide["drawn"][-1])
    notices = [n for n in page.evaluate("window.notices") if "ResizeObserver" in n]
    check("no ResizeObserver notice", not notices, notices[:1])
    browser.close()
sys.exit(1 if failed else 0)
