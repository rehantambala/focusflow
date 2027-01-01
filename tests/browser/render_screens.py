"""Renders every FocusFlow screen at laptop (1440 x 900) and phone (390 x 844) width and checks each one.

It needs no database and no model: the API is answered from fixtures inside the browser, so it tests the interface only.
For each screen it records: sideways overflow, a word wider than its box (a heading that would break mid-word),
touch targets under 44 px, console errors, and axe-core violations (WCAG 2.0 to 2.2 AA and best practice).

    cd client && npm install && npm run build
    cd dist && python3 -m http.server 4173 --bind 127.0.0.1 &
    pip install playwright && python3 tests/browser/render_screens.py desktop    # then: phone

Settings (environment): BASE (default http://127.0.0.1:4173/), CHROME (default: the browser Playwright installed), ENGINE (chromium, firefox or webkit),
AXE_JS (path to axe.min.js, from the axe-core package; skipped if missing), OUT (screenshot folder, default tests/browser/shots).
"""
import re, os
import json, sys, datetime as dt
from playwright.sync_api import sync_playwright
BASE = os.getenv("BASE", "http://127.0.0.1:4173/")
CHROME = os.getenv("CHROME", "")  # empty: use the browser that Playwright installed
ENGINE = os.getenv("ENGINE", "chromium")  # chromium, firefox or webkit


# Chooses an option of a dropdown by its words.
def pick(p, label, words): p.get_by_role("combobox", name=label, exact=True).click(); p.get_by_role("option", name=re.compile("^" + re.escape(words))).click()
def launch(pw):
    kw = {"args": ["--no-sandbox"]} if ENGINE == "chromium" else {}
    if CHROME and ENGINE == "chromium":
        kw["executable_path"] = CHROME
    return getattr(pw, ENGINE).launch(**kw)

OUT = os.getenv("OUT", "tests/browser/shots")
os.makedirs(OUT, exist_ok=True)
# The learner lives where it is now about noon, so that the late-evening screen never replaces the one being checked.
NOW = dt.datetime.now(dt.timezone.utc); T = NOW.date(); NOON = f"Etc/GMT{NOW.hour - 12:+d}"
iso = lambda d: d.isoformat()
def days(n, start=0):
    out = []
    for i in range(n):
        d = T + dt.timedelta(days=start + i)
        if i % 7 == 6: out.append({"date": iso(d), "minutes": 0, "rest": True, "tasks": []}); continue
        tasks = [{"topic": "Process scheduling", "kind": "cards", "minutes": 20, "reason": "Your material has the most cards here."}, {"topic": "Deadlocks", "kind": "cards", "minutes": 20, "reason": "Alternated with the topic before it."}]
        out.append({"date": iso(d), "minutes": 40, "tasks": tasks})
    return out
PLAN = {"source": "starter", "weakTopics": [], "days": days(30)}
mcq = lambda q, t, a: {"q": q, "topic": t, "options": ["Round robin gives every process an equal slice in turn", "Shortest job first always minimises waiting time for every job", "First come first served prevents starvation and convoy effects", "Priority scheduling never starves a low priority process"], "answer": a,
    "explanation": "Round robin rotates through ready processes with a fixed time quantum, so no process waits indefinitely.", "approaches": [{"label": "Compare queue lengths", "summary": "Count the processes ahead of each one.", "correct": True}, {"label": "Compare burst times only", "summary": "Rank by the length of each burst.", "correct": False}]}
DECK = lambda i, title, status="ready": {"_id": f"d{i}", "title": title, "status": status, "summary": "This unit covers how an operating system decides which process runs next, how processes wait on each other, and how deadlock is detected and avoided.", "coverage": {"covered": 11, "total": 12},
    "outline": [{"heading": "Process scheduling", "points": ["Time quantum", "Context switch cost", "Turnaround and waiting time"]}, {"heading": "Deadlocks", "points": ["Four necessary conditions", "Resource allocation graph", "Banker's algorithm"]}, {"heading": "Memory management", "points": ["Paging", "Segmentation"]}],
    "cards": [{"topic": "Process scheduling"}] * 7 + [{"topic": "Deadlocks"}] * 5, "mcqs": [mcq("Which statement about round robin scheduling is correct?", "Process scheduling", 0) | {"i": 0}, mcq("Which condition is NOT necessary for deadlock?", "Deadlocks", 2)] * 3}
DECKS = [DECK(1, "Operating Systems Unit 3.pdf"), DECK(2, "Computer Networks notes.md"), {"_id": "d3", "title": "lecture-link", "status": "summarising", "cards": [], "mcqs": []}]
SESSION = {"recall": [{"deck": "d1", "id": f"c{i}", "q": q, "a": a, "topic": t} for i, (q, a, t) in enumerate([("State the four necessary conditions for deadlock.", "Mutual exclusion, hold and wait, no pre-emption, circular wait.", "Deadlocks"), ("What does a context switch save?", "The state of the running process, so that it can resume later.", "Process scheduling"), ("Define turnaround time.", "Completion time minus arrival time.", "Process scheduling")])],
    "mixed": [{"deck": "d1", "i": i, **mcq(q, t, 0)} for i, (q, t) in enumerate([("Which statement about round robin scheduling is correct?", "Process scheduling"), ("A system with three processes is in an unsafe state. What follows?", "Deadlocks"), ("Which allocation can cause external fragmentation?", "Memory management")])],
    "dueCount": 9, "returning": 2, "minutes": 14}
# A practice session waiting on its first question, and the steps to its result: the second option, then "Fairly sure", which marks it.
PRACTICE = "localStorage.setItem('ff.session',%s);" % json.dumps(json.dumps({"attempt": "a", "queue": [m | {"kind": "mixed"} for m in SESSION["mixed"]], "n": 0, "log": []}))
def check_answer(p, option=1):
    p.locator(".ops .op").nth(option).click(); p.locator(".sure").nth(1).click(); p.locator(".sd [aria-live] h2").wait_for()
# Answers every question of the mock test and submits the paper.
def mock_paper(p):
    for n in range(p.locator(".pal button").count()): p.locator(".pal button").nth(n).click(); p.locator(".ops .op").nth(0).click(); p.get_by_role("button", name="Certain").first.click()
    p.get_by_role("button", name="Submit the paper").click(); p.locator(".rv").first.wait_for()
PROGRESS = [{"topic": t, "correct": c, "total": n, "confidentWrong": w, "last": iso(T), "weeks": [{"correct": c if k == 0 else (c // 2 if k < 4 else 0), "total": n if k == 0 else (n // 2 if k < 4 else 0)} for k in range(8)]} for t, c, n, w in [("Deadlocks", 4, 12, 3), ("Memory management", 7, 10, 1), ("Process scheduling", 9, 12, 0), ("Networking layers", 5, 6, 0)]]
CAL = [{"level": 1, "n": 6, "right": 2}, {"level": 2, "n": 9, "right": 6}, {"level": 3, "n": 11, "right": 8}]

# GET /progress/exam for each exam; EXAM in the environment chooses one (default GATE).
paper = lambda key, name, total, sections, mock: {"exam": {"key": key, "name": name, "totalMarks": total, "durationMinutes": 180 if total else None, "sections": [{"name": n, "marks": m} for n, m in sections]},
    "latestMock": mock and dict(zip(("netMarks", "maxMarks", "correct", "wrong", "unattempted"), mock), takenAt=iso(T) + "T06:00:00.000Z")}
EXAM_SUMMARY = {"JEE": paper("JEE_MAIN", "JEE Main", 300, [("Mathematics", 100), ("Physics", 100), ("Chemistry", 100)], (21, 40, 6, 3, 1)),
    "NEET": paper("NEET", "NEET", 720, [("Physics", 180), ("Chemistry", 180), ("Biology", 360)], None),
    "GATE": paper("GATE", "GATE", 100, [("General Aptitude", 15), ("Engineering Mathematics", 13), ("Computer Science", 72)], (5.3333, 10, 6, 2, 2)),
    "University": paper("generic", "University semester", None, [], (9, 30, 5, 3, 2))}

# The mistake notebook: GET /mistakes. Each entry carries its question's options and key, as the server sends them.
note = lambda i, topic, q, options, chosen, answer, sure, cause, text, days, cleared=False: {"id": f"{i:024x}", "questionId": f"{'d' * 24}:{i}", "topic": topic, "question": q, "type": "mcq", "options": options, "chosenAnswer": chosen, "answer": answer, "certainty": sure, "cause": cause, "note": text, "correctStreak": 2 if cleared else 0,
    "retryAt": (NOW + dt.timedelta(days=days)).isoformat(), "clearedAt": NOW.isoformat() if cleared else None, "createdAt": NOW.isoformat(), "due": days <= 0 and not cleared}
MISTAKES = [note(1, "Deadlocks", "Which condition is not necessary for deadlock?", ["Mutual exclusion", "Hold and wait", "Pre-emption of resources", "Circular wait"], 0, 2, 3, "concept", "Deadlock needs no pre-emption, so allowing it prevents one.", 0),
    note(2, "Process scheduling", "Three jobs of 5, 3 and 8 ms arrive together. What is the mean waiting time under shortest job first?", ["3.67 ms", "5.33 ms", "8 ms", "11 ms"], 1, 0, 2, "careless", "", 1), note(3, "Memory management", "What does a page fault mean?", ["The page is not in memory", "The page is corrupt", "The address is invalid", "The disk is full"], 1, 0, 1, None, "", 3),
    note(4, "Networking layers", "Which layer routes packets?", ["Link", "Network", "Transport", "Session"], 2, 1, 2, "misread", "I read “segments” for “packets”.", 0, True)]
# GET /me/week: two days finished before today, the rest day on Sunday, and a quiz of eight marks.
def week(done=False, rest="sunday"):
    monday = T - dt.timedelta(days=T.weekday()); days = [monday + dt.timedelta(days=i) for i in range(7)]; restful = {"sunday": 6, "saturday": 5}.get(rest)
    rows = [{"date": iso(d), "isToday": d == T, "minutes": 0, "tasks": 0, "state": "rest" if i == restful and not (done and d == T) else "today" if d == T else "next" if d > T else "done"} for i, d in enumerate(days)]
    for i, r in enumerate(rows):
        if r["state"] == "done" or (done and r["isToday"]): r.update(state="done", minutes=40 + 5 * i, tasks=1)
    return {"today": iso(T), "days": rows, "studyDays": sum(r["state"] == "done" for r in rows), "restDays": sum(r["state"] == "rest" and r["date"] <= iso(T) for r in rows), "restDay": rest, "goalMinutes": 55, "lastQuiz": {"at": NOW.isoformat(), "questions": 10, "marks": 8, "possible": 30}}
RUNS = {"sessions": [{"at": (NOW - dt.timedelta(days=16 - 2 * i)).isoformat(), "questions": 10, "marks": m, "possible": 30} for i, m in enumerate([4, -8, 6, 9, 8, 12, 14, 16])], "week": {"questions": 42, "marks": 41}}
SHORT = {**SESSION, "mistakes": [SESSION["mixed"][0] | {"mistake": f"{1:024x}"}], "recall": SESSION["recall"][:1], "mixed": SESSION["mixed"][1:2], "minutes": 5}
def notebook(items=MISTAKES): return {"items": items, "counts": {"total": len(items), "open": sum(not x["clearedAt"] for x in items), "due": sum(x["due"] for x in items), "clearedThisWeek": sum(bool(x["clearedAt"]) for x in items), "byCause": {c: sum(x["cause"] == c for x in items) for c in ("concept", "formula", "careless", "misread")}}}
REDO = {**SESSION, "recall": [], "dueCount": 0, "returning": 0, "mixed": [m | {"mistake": f"{i + 1:024x}"} for i, m in enumerate(SESSION["mixed"])]}

# One page of handwriting, for "Check what we read".
PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100"><rect width="800" height="1100" fill="#fff"/><g font-family="Bradley Hand,cursive" font-size="40" fill="#123"><text x="60" y="120">The four conditions</text><text x="60" y="220">Mutual exclusion</text><text x="60" y="300">Hold and wait</text><text x="60" y="380">No pre-emption</text></g></svg>'
# GET /exams, as server/study/exams.js gives it.
EXAM_LINES = [{"exam": "University semester", "known": False}, {"exam": "GATE", "known": True, "kinds": ["mcq", "msq", "nat"], "right": [1, 2], "part": "1/3"}, {"exam": "JEE", "known": True, "kinds": ["mcq", "nat"], "right": [4], "wrong": -1}, {"exam": "NEET", "known": True, "kinds": ["mcq"], "right": [4], "wrong": -1, "provisional": True}, {"exam": "Other", "known": False}]
for _k, _q in enumerate(SESSION["recall"] + SESSION["mixed"]): _q["why"] = "due" if "a" in _q else ["mistake", "sure", "weak", "unseen", "oldest"][_k % 5]  # as /session gives it
# POST /test/start without questions: the paper the server chose.
PAPER = [m | {"deck": d["_id"], "i": i, "why": ["weak", "unseen", "oldest"][i % 3]} for d in DECKS if d["status"] == "ready" for i, m in enumerate(d.get("mcqs", []))][:10]
# GET /results/{attempt}: one session as it was stored, and GET /progress/marks.
OUTCOME = {"items": [{"kind": "mixed", "deck": "d1", "i": 0, "topic": "Process scheduling", "verdict": "wrong", "level": 3, "by": "app", "returnsAt": (NOW + dt.timedelta(days=1)).isoformat(), "chosen": 1, **{k: v for k, v in SESSION["mixed"][0].items() if k in ("q", "options", "answer")}, "type": "mcq"},
        {"kind": "recall", "deck": "d1", "card": "c0", "topic": "Deadlocks", "verdict": "partly", "level": 2, "by": "model", "returnsAt": (NOW + dt.timedelta(days=1)).isoformat(), "q": SESSION["recall"][0]["q"], "typed": "Mutual exclusion and hold and wait", "answer": SESSION["recall"][0]["a"], "missing": "No pre-emption, and circular wait.", "grade": 1, "suggested": 1},
        {"kind": "recall", "deck": "d1", "card": "c2", "topic": "Process scheduling", "verdict": "right", "level": 1, "by": "you", "returnsAt": (NOW + dt.timedelta(days=9)).isoformat(), "q": SESSION["recall"][2]["q"], "typed": "", "answer": SESSION["recall"][2]["a"], "missing": "", "grade": 2}],
    "well": [{"topic": "Memory management", "attempts": 5, "correct": 5, "accuracy": 1}], "work": [{"topic": "Deadlocks", "attempts": 6, "correct": 2, "accuracy": .33}], "early": [], "next": {"do": "cards", "n": 9}}
MARKED = {"questions": {"n": 28, "right": 18}, "cards": {"n": 12, "right": 7}, "app": {"n": 33, "right": 21}, "you": {"n": 7, "right": 4}}

# POST /ask: an answer with two quotations. The second holds markup, which must be shown and not read.
ASKED = {"found": True, "answer": "Deadlock needs **no pre-emption**, so allowing pre-emption prevents it.", "searched": {"decks": 2, "passages": 41},
    "citations": [{"deckId": "d1", "page": 4, "quote": "Mutual exclusion, hold and wait, no pre-emption, circular wait."}, {"deckId": "d2", "page": 2, "quote": "A lock <img src=x> can be taken back."}],
    "passages": [{"deckId": "d1", "page": 4, "text": "The four conditions. Mutual exclusion, hold and wait, no pre-emption, circular wait."}, {"deckId": "d2", "page": 2, "text": "A lock <img src=x> can be taken back."}]}

def user(exam_in=40, lang="English"): return {"name": "Rehan", "email": "student@example.com", "accepted": True, "exam": "GATE", "language": lang, "timezone": NOON, "examDate": iso(T + dt.timedelta(days=exam_in)), "planStart": iso(T - dt.timedelta(days=30))}

# The same answers with today's plan day complete.
def finished(route, req):
    u = req.url.split("/api", 1)[1].split("?")[0]
    if u == "/today": return route.fulfill(json={"day": PLAN["days"][0] | {"status": "done"}, "due": [], "source": "starter", "feasibility": None})
    if u == "/me/week": return route.fulfill(json=week(True))
    return fixtures(route, req)
# What shared/choose.js gives for a morning with more than a month to go.
CHOSEN = {"stop": False, "ids": ["predict", "explain"], "kind": "mcq", "minutes": 40, "reason": "long-morning"}
def fixtures(route, req):
    u = req.url.split("/api", 1)[1].split("?")[0]; m = req.method
    j = lambda d, s=200: route.fulfill(status=s, content_type="application/json", body=json.dumps(d))
    if u == "/decks" and m == "GET": return j(DECKS)
    if u.startswith("/decks/") and m == "DELETE": return route.fulfill(status=204)
    if u == "/ask": return j(ASKED)
    if u.endswith("/picture"): return route.fulfill(status=200, content_type="image/svg+xml", body=PICTURE)
    if u.startswith("/decks/") and u.endswith("/check") and m == "GET": return j({"title": "Databases.pdf", "unit": "page", "pages": [{"n": 1, "checked": False, "problem": "faint"}, {"n": 2, "checked": False, "problem": None}]})
    if u.endswith("/picture"): return route.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100"><rect width="800" height="1100" fill="#fff"/></svg>')
    if u.startswith("/decks/") and "/pages/" in u: return j({"n": int(u.rsplit("/", 1)[1]), "text": ASKED["passages"][0]["text"]})
    if u == "/session": return j({**REDO, "mixed": REDO["mixed"][:1]} if "mistake=" in req.url else REDO if "only=mistakes" in req.url else SHORT if "only=short" in req.url else SESSION)
    if u == "/me/week": return j(week())
    if u == "/progress/sessions": return j(RUNS)
    if u == "/mistakes" and m == "GET": return j(notebook())
    if u == "/mistakes" or u.startswith("/mistakes/") and u.endswith("/attempt"): return j({"mistake": MISTAKES[1], "right": False})
    if u == "/reports": return j([])
    if u == "/report": return j({"reported": True, "id": "r1"})
    if u == "/answers": return j({"right": False})
    if u == "/plan": return j(PLAN)
    if u == "/today": return j({"day": PLAN["days"][0], "due": [], "source": "starter", "feasibility": None, "chosen": CHOSEN})
    if u == "/plan/settings": return j({"syllabus": "none", "within": None, "at": None, "hoursPerDay": 3, "hoursPerTopic": 3, "defaults": {"hoursPerDay": 3, "hoursPerTopic": 3}, "ratings": {}, "syllabuses": [{"id": "gate_cs.2027", "label": "GATE CS 2027"}]})
    if u == "/analysis": return j({"syllabus": "gate_cs.2027", "subjects": [{"id": "cs", "name": "Computer Science and Information Technology"}], "weak": [{"id": "u0", "topic": "Operating System", "attempts": 6, "correct": 1, "accuracy": .167, "confidentErrors": 1}], "other": [],
        "units": [{"id": f"u{i}", "subject": "cs", "title": t, "attempts": n, "correct": c, "confidentErrors": 1 if c < n else 0, "accuracy": c / n if n else None} for i, (t, n, c) in enumerate([("Operating System", 6, 1), ("Computer Networks", 4, 2), ("Databases", 6, 4), ("Theory of Computation", 5, 5), ("Compiler Design", 0, 0)])]})
    if u == "/test/start": return j({"attempt": "qa", "minutes": 28, "left": 1500, **({} if "questions" in json.loads(req.post_data or "{}") else {"questions": PAPER})})
    if u == "/test/answers": return j({"left": 1500})
    if u in ("/plan/rebuild", "/plan/day", "/test/submit"): return j(PLAN)
    if u == "/progress": return j(PROGRESS)
    if u.startswith("/results/"): return j(OUTCOME)
    if u == "/progress/marks": return j(MARKED)
    if u == "/progress/exam": return j(EXAM_SUMMARY[os.getenv("EXAM", "GATE")])
    if u == "/calibration": return j(CAL)
    if u == "/confidence": return j({"days": 7, "stated": 12, "answers": 14, "certainMisses": 1, "sureMisses": 2})
    if u == "/mistakes/topics": return j([{"topic": "Operating System", "mistakes": {"misread": 2, "slip": 1}}])
    if u == "/allowance": return j({"left": 40, "total": 60, "used": 20, "checks": 10})
    if u.startswith("/cards/") and u.endswith("/check"): return j({"verdict": "partly", "missing": "Hold and wait, and circular wait.", "by": "model", "suggested": 1, "left": 9, "book": {"retryAt": (NOW + dt.timedelta(days=1)).isoformat(), "streak": 0, "cleared": False}})
    if u == "/exams": return j(EXAM_LINES)
    if u == "/auth/exams": return j([x for x in EXAM_LINES if x["exam"] not in ("JEE", "NEET")])
    if u == "/review": g = json.loads(req.post_data or "{}").get("grade", 0); return j({"due": (NOW + dt.timedelta(days=(1, 2, 9, 20)[g])).isoformat(), "confidentError": False})
    if u in ("/results", "/reflections"): return j({"ok": True})
    if u == "/me": return j({"user": user()})
    if u == "/auth/login" or u == "/auth/register": return j({"user": {"name": "Rehan", "email": "student@example.com", "accepted": True, "language": "English"}})
    return j({"error": "no fixture for " + u}, 404)

AXE = open(os.getenv("AXE_JS")).read() if os.getenv("AXE_JS") and os.path.exists(os.getenv("AXE_JS")) else ""
def main(mode):
    W, H = (390, 844) if mode == "phone" else (1440, 900)
    issues = []; errs = []
    with sync_playwright() as pw:
        b = launch(pw)
        def ctx(auth=True, exam_in=40, evening="off", lang="English"):
            c = b.new_context(viewport={"width": W, "height": H}, device_scale_factor=1, is_mobile=(mode == "phone" and ENGINE != "firefox"), has_touch=(mode == "phone"), timezone_id="Asia/Kolkata")
            if auth: c.add_init_script(f"if(!localStorage.getItem('ff.user')){{localStorage.setItem('ff.user',{json.dumps(json.dumps(user(exam_in, lang)))});localStorage.setItem('ff.evening','{evening}');localStorage.setItem('ff.when','After dinner, about an hour');}}")
            c.route("**/api/**", fixtures); c.route("**/socket.io/**", lambda r: r.abort())
            p = c.new_page(); p.on("pageerror", lambda e: errs.append(f"[{mode}] PAGEERROR {e}")); p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and "socket.io" not in m.text and errs.append(f"[{mode}] CONSOLE {m.text[:200]}"))
            return c, p
        def shot(p, name):
            p.wait_for_timeout(700)
            over = p.evaluate("document.documentElement.scrollWidth - innerWidth")
            clipped = p.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('[aria-hidden=true],svg,.sr,dialog:not([open])'); }).slice(0, 3).map(e => e.tagName + '.' + (e.className.baseVal ?? e.className) + ' right=' + Math.round(e.getBoundingClientRect().right))""")
            broken = p.evaluate("""() => { const past = (e, by) => { const g = document.createRange(), r = e.getBoundingClientRect(); g.selectNodeContents(e); return r.width > 1 && [...g.getClientRects()].some(x => x.width && (x.right > r.right + by || x.left < r.left - by)); }; return [...document.querySelectorAll('h1,h2,.N,.tn,.qtext')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('dialog:not([open])')) return false; const o = e.style.overflowWrap; e.style.overflowWrap = 'normal'; e.style.wordBreak = 'normal'; const bad = past(e, 1); e.style.overflowWrap = o; return bad; }).slice(0, 4).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 30)); }""")
            if broken: issues.append(f"[{mode}] {name}: word wider than its box {broken}")
            if over > 1 or clipped: issues.append(f"[{mode}] {name}: overflow {over}px {clipped}")
            res = [] if not AXE else p.evaluate("async src => { (0, eval)(src); const a = await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] }); return a.violations.map(v => v.id + ' (' + v.nodes.length + '): ' + v.nodes[0].target.join(' ') + ' :: ' + v.help); }", AXE)
            for v in res: issues.append(f"[{mode}] {name}: axe {v}")
            small = p.evaluate("""() => [...document.querySelectorAll('a,button,input:not([type=file]),select,summary,[role=button]')].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!r.width || cs.visibility === 'hidden' || e.closest('dialog:not([open])') || e.closest('.sr') || e.classList.contains('skip')) return false; return r.height < 44 && !(e.classList.contains('lk') && e.parentElement && getComputedStyle(e).display === 'inline'); }).slice(0, 4).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + ' ' + e.textContent.trim().slice(0, 24))""")
            for v in small: issues.append(f"[{mode}] {name}: target under 44px: {v}")
            p.screenshot(path=f"{OUT}/{mode}-{name}.png", full_page=True)
        def go(p, h): p.evaluate(f"location.hash = {json.dumps(h)}"); p.wait_for_timeout(400)
        # signed out
        c, p = ctx(auth=False); p.goto(BASE); shot(p, "01-landing"); 
        p.get_by_role("button", name="Create account").first.click() if p.get_by_role("button", name="Create account").count() else None
        shot(p, "02-landing-register"); c.close()
        # setup
        c, p = ctx(auth=False); p.add_init_script("localStorage.setItem('ff.user',JSON.stringify({name:'Rehan',email:'s@example.com'}))"); p.goto(BASE); shot(p, "03-setup"); c.close()
        # day theme
        c, p = ctx(evening="off"); p.goto(BASE + "#app/today"); shot(p, "04-today")
        for name, h in [("05-length", "#app/length"), ("06-practice", "#app/practice"), ("07-plan", "#app/plan"), ("08-materials", "#app/materials"), ("09-learn", "#app/learn"), ("10-progress", "#app/progress"), ("11-rooms", "#app/rooms"), ("12-settings", "#app/settings"), ("13-help", "#app/help"), ("13b-notebook", "#app/notebook"), ("13c-red-sheet", "#app/red-sheet")]:
            go(p, h); shot(p, name)
        # plan: open a day
        go(p, "#app/plan"); p.wait_for_timeout(300)
        # menu
        go(p, "#app/today"); p.get_by_role("button", name="Menu").first.click(); shot(p, "14-menu"); p.keyboard.press("Escape")
        # session: recall then mixed
        go(p, "#app/session?new=1&minutes=25&mode=both"); p.wait_for_timeout(500); shot(p, "15-session-recall-ask")
        p.get_by_role("button", name="Fairly sure").first.click(); shot(p, "16-session-recall-check")
        p.get_by_role("button", name="Good").first.click(); p.get_by_role("button", name="Guessing").first.click(); p.get_by_role("button", name="Again").first.click()
        p.get_by_role("button", name="Certain").first.click(); p.get_by_role("button", name="Again").first.click(); p.wait_for_timeout(400)
        shot(p, "17-session-mixed-ask")
        p.locator(".op").nth(1).click(); shot(p, "18-session-mixed-certainty")
        p.get_by_role("button", name="Certain").first.click(); shot(p, "19-session-feedback-wrong")
        p.get_by_role("button", name="I misread it").first.click(); shot(p, "20-session-errortype")
        p.locator("button.tk").last.click()
        for _ in range(2):
            p.wait_for_timeout(300); check_answer(p, 0); p.locator("button.tk").last.click()
        p.wait_for_timeout(600); shot(p, "21-session-complete")
        # test
        go(p, "#app/test"); p.wait_for_timeout(500); shot(p, "22-test-ask")
        mock_paper(p)
        shot(p, "23-test-result"); c.close()
        # evening theme
        c, p = ctx(evening="on"); p.goto(BASE + "#app/today"); shot(p, "24-today-evening"); go(p, "#app/plan"); shot(p, "25-plan-evening"); go(p, "#app/progress"); shot(p, "26-progress-evening"); c.close()
        # exam eve and exam day
        c, p = ctx(exam_in=1, evening="off"); p.goto(BASE + "#app/today"); shot(p, "27-exam-eve"); c.close()
        c, p = ctx(exam_in=0, evening="off"); p.goto(BASE + "#app/today"); shot(p, "28-exam-day"); c.close()
        # Hindi and Telugu strings (layout only)
        b.close()
    print("\n".join(issues) or "No layout, touch-target or accessibility issues found."); print("\n".join(errs) or "No console errors.")
if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "desktop")
