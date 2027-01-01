"""Ask your notes in a real browser: each state, the focus, the keyboard, and what is sent.
    BASE=http://localhost:4173/ tests/browser/.venv/bin/python tests/browser/ask.py"""
import json, sys
from playwright.sync_api import sync_playwright
from render_screens import BASE, OUT, fixtures, launch, user
failures, ran = [], 0
def check(ok, what):
    global ran; ran += 1
    if not ok: failures.append(what); print("FAIL", what)
NONE = {"found": False, "answer": "Your notes do not answer this.", "citations": [], "searched": {"decks": 2, "passages": 41}}
with sync_playwright() as pw:
    b = launch(pw)
    def page(reply=None, status=200, decks=None, width=390, offline=False, evening="off", hold=False):
        c = b.new_context(viewport={"width": width, "height": 844}, timezone_id="Asia/Kolkata", reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.evening','{evening}');if(!localStorage.getItem('ff.user'))localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))})")
        sent, held = [], []
        def api(r, q):
            if q.url.endswith("/ask"):
                sent.append(json.loads(q.post_data))
                if hold: held.append(r); return
                if offline: return r.abort()
                if reply is not None: return r.fulfill(status=status, json=reply)
            if q.url.endswith("/decks") and decks is not None: return r.fulfill(json=decks)
            return fixtures(r, q)
        c.route("**/api/**", api); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/ask"); p.locator("main h1").wait_for(); return c, p, sent, held
    def ask(p, text="Which condition is not needed for deadlock?"): p.get_by_label("Your question").fill(text); p.keyboard.press("Enter")
    def focused(p): p.wait_for_function("document.activeElement.id === 'ask-h'"); return p.evaluate("document.activeElement.textContent + ' | ' + document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent")

    c, p, sent, _ = page(); button = p.get_by_role("button", name="Ask", exact=True); check(button.is_disabled(), "nothing can be sent before a question is written")
    p.get_by_label("Your question").fill("x" * 600); check(p.get_by_text("500 of 500 characters").is_visible(), "the box stops at 500 characters and counts them")
    p.get_by_label("Computer Networks notes.md").check(); ask(p); check("Answer from your notes | " in focused(p) and "pre-emption" in focused(p), "found: focus is on the answer, which is read out")
    check(sent == [{"question": "Which condition is not needed for deadlock?", "decks": ["d2"]}], f"the question and the chosen uploads are sent, once {sent}")
    check(p.locator(".ask-c > li").count() == 2 and p.locator(".ask-c q").first.inner_text() == "Mutual exclusion, hold and wait, no pre-emption, circular wait.", "each citation shows its quotation"); check(p.evaluate("getComputedStyle(document.querySelector('.ask-c > li')).listStyleType + getComputedStyle(document.querySelector('.ask-c > li')).display") == "decimallist-item", "the citations are numbered")
    check(p.locator(".ask-r q b, .ask-r img").count() == 0 and "<img" in p.locator(".ask-c q").nth(1).inner_text(), "text from the notes is never read as HTML")
    p.get_by_role("button", name="From page 4").click(); p.locator("dialog[open]").wait_for(); check(p.locator("dialog[open]").get_by_text("Mutual exclusion").first.is_visible(), "a citation opens its page"); p.keyboard.press("Escape")
    check(not p.locator(".ask-p li").first.is_visible(), "the passages start closed"); p.get_by_text("Show the passages used").focus(); p.keyboard.press("Enter"); check(p.locator(".ask-p li").count() == 2 and p.get_by_text("Operating Systems Unit 3.pdf, page 4").is_visible(), "the passages open by keyboard, with their pages"); c.close()

    c, p, _, held = page(hold=True); ask(p); p.get_by_role("status").get_by_text("Searching your notes").wait_for(); check(p.get_by_role("button", name="Ask", exact=True).is_disabled(), "loading: the reason is stated and a second question waits"); held[0].fulfill(json=NONE)
    text = focused(p); check(text == "Your notes do not answer this | 2 uploads were searched, in 41 passages.", f"not found: what was searched is said ({text})"); check(p.get_by_text("Upload the chapter that covers it, then ask again.").is_visible() and p.locator(".ask-r a[href='#app/materials']").count() == 1, "not found: one suggestion, with its link"); c.close()
    for code in ({"error": "Many questions were asked in the last minute. Wait a moment, then try again."}, {"error": "Today's allowance is used up.", "code": "allowance"}):
        c, p, _, _ = page(code, 429); ask(p); check(focused(p) == "No more questions for now | " + code["error"], "limit: the reason is given"); check(p.get_by_role("button", name="Try again").count() == 0, "limit: no button that cannot help"); c.close()
    c, p, sent, _ = page(offline=True); ask(p); check(focused(p).startswith("The question was not answered | "), "network error: it is said"); n = len(sent); p.get_by_role("button", name="Try again").click(); p.wait_for_timeout(400); focused(p); check(len(sent) > n and p.get_by_label("Your question").input_value() != "", "network error: the question is kept and can be sent again"); c.close()
    c, p, _, _ = page(decks=[]); check(p.get_by_role("link", name="Hand over your notes").is_visible() and p.locator("textarea").count() == 0, "no uploads: the way to add one, and no box"); c.close()
    c = b.new_context(viewport={"width": 1280, "height": 844}, reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('ff.user',{json.dumps(json.dumps(user()))})"); c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE + "#app/learn"); p.get_by_role("link", name="Ask about it").click(); p.get_by_label("Your question").wait_for(); check("Ask your notes" in p.title(), "the screen is reached from Learn"); c.close()
    for width in (320, 390, 1440):
        for evening in ("off", "on"):
            c, p, _, _ = page(width=width, evening=evening); ask(p); focused(p); p.get_by_text("Show the passages used").click(); check(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"no sideways scroll at {width} px")
            small = p.evaluate("[...document.querySelectorAll('main button, main .ask-d, main summary, main a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map(e => e.textContent)"); check(not small, f"targets are at least 44 px at {width}: {small}"); p.screenshot(path=f"{OUT}/ask-{width}-{evening}.png", full_page=True); c.close()
    b.close()
print(f"{ran - len(failures)} of {ran} checks passed"); sys.exit(1 if failures else 0)
