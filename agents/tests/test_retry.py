"""Retries and the fallback model, with stand-ins: first a stub in place of the call, then a local server in place of Gemini for both frameworks.
No key or network is used. Run from the agents folder:  python -m unittest discover -s tests -v"""
import asyncio, json, os, sys, threading, time, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from types import SimpleNamespace
import no_telemetry  # before anything that loads CrewAI
import httpx
from google.genai import errors
import retry

SPARE = "gemini-3.8-flash"     # the default fallback
QUICK = {"FOCUSFLOW_MODEL": "", "GEMINI_RETRY_BASE_MS": "1", "FOCUSFLOW_MAX_ATTEMPTS": "", "FOCUSFLOW_FALLBACK_MODEL": ""}


class Usage(unittest.TestCase):
    def test_the_counts_of_an_answer_are_kept_as_numbers_and_missing_ones_do_no_harm(self):
        full = SimpleNamespace(usage_metadata=SimpleNamespace(prompt_token_count=100, candidates_token_count=20, thoughts_token_count=7, cached_content_token_count=None), text="words")
        job = retry.Job()
        for out in (full, SimpleNamespace(usage_metadata=None), object()):
            retry.run(lambda m, out=out: out, "m", job)
        self.assertEqual(job.report()["usage"], [{"prompt": 100, "output": 20, "thinking": 7}])
        empty = retry.Job()

        async def send(m):
            return object()
        asyncio.run(retry.arun(send, "m", empty))
        self.assertNotIn("usage", empty.report())


class Reply:
    def __init__(self, headers):
        self.headers = headers


def error(code, headers=None):
    return errors.APIError(code, {"error": {"code": code, "message": "stub", "status": "STUB"}}, Reply(headers or {}))


def daily():
    """The 429 that Gemini sends when a model's per-day quota is gone."""
    return errors.APIError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "Quota exceeded",
                                           "details": [{"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}, Reply({}))


def stub(*outcomes):
    """A call that answers with each outcome in turn and remembers which model it was asked for."""
    left, asked = list(outcomes), []

    def send(model):
        asked.append(model)
        o = left.pop(0)
        if isinstance(o, Exception):
            raise o
        return o
    return send, asked


@mock.patch.dict(os.environ, QUICK)
class Policy(unittest.TestCase):
    def setUp(self):
        retry._spent.clear()
        self.addCleanup(retry._spent.clear)

    def test_503_500_200_succeeds_on_the_main_model(self):
        send, asked = stub(error(503), error(500), "ok")
        job = retry.Job()
        self.assertEqual(retry.run(send, "main", job), "ok")
        self.assertEqual(asked, ["main"] * 3)
        self.assertEqual(job.report(), {"calls": 3, "retries": 2, "fallback": False, "model": "main"})
        self.assertEqual(job.status(), {"status": "running"})

    def test_two_503s_then_the_fallback(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "4"}):
            send, asked = stub(error(503), error(503), "ok", error(503), "ok")
            job = retry.Job()
            self.assertEqual(retry.run(send, "main", job), "ok")
            self.assertEqual(asked, ["main", "main", SPARE])
            self.assertEqual(job.report(), {"calls": 3, "retries": 2, "fallback": True, "model": SPARE})
            self.assertEqual(retry.run(send, "main", job), "ok")     # each call counts its own 503s
        self.assertEqual(asked[3:], ["main", "main"])

    def test_the_fallback_is_asked_once_after_two_503s(self):
        send, asked = stub(*[error(503)] * 3)
        self.assertRaises(errors.APIError, retry.run, send, "main", retry.Job())
        self.assertEqual(asked, ["main", "main", SPARE])

    def test_a_fallback_that_stands_alone_keeps_its_attempts(self):
        retry.spend("main")
        send, asked = stub(error(503), error(503), error(503), "ok")
        self.assertEqual(retry.run(send, "main"), "ok")
        self.assertEqual(asked, [SPARE] * 4)

    def test_at_most_eight_attempts_and_one_fallback(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "50", "FOCUSFLOW_FALLBACK_MODEL": "spare"}):
            send, asked = stub(*[error(500)] * 9)
            self.assertRaises(errors.APIError, retry.run, send, "main", retry.Job())
        self.assertEqual(asked, ["main"] * 4 + ["spare"])

    def test_each_retried_code(self):
        for code in (429, 500, 503, 504):
            send, asked = stub(error(code), "ok")
            self.assertEqual(retry.run(send, "main"), "ok", code)
            self.assertEqual(len(asked), 2, code)

    def test_400_401_403_are_not_retried(self):
        for code in (400, 401, 403):
            send, asked = stub(error(code), "ok")
            job = retry.Job()
            with self.assertRaises(errors.APIError) as c:
                retry.run(send, "main", job)
            self.assertEqual((c.exception.code, asked, job.fallback), (code, ["main"], False))

    def test_retry_after_is_honoured(self):
        waits = []
        with mock.patch.object(retry.time, "sleep", waits.append):
            send, _ = stub(error(429, {"retry-after": "7"}), "ok")
            retry.run(send, "main")
        self.assertEqual(waits, [7.0])

    def test_a_wait_the_job_cannot_afford_goes_to_the_fallback(self):
        send, asked = stub(error(429, {"retry-after": "600"}), "ok")
        self.assertEqual(retry.run(send, "main", retry.Job(170)), "ok")
        self.assertEqual(asked, ["main", SPARE])

    def test_a_per_day_quota_moves_the_job_to_the_fallback_which_then_has_the_attempts(self):
        send, asked = stub(daily(), error(503), "ok", "ok"); job = retry.Job()
        self.assertEqual(retry.run(send, "main", job), "ok")
        self.assertEqual(asked, ["main", SPARE, SPARE]); self.assertTrue(job.fallback); self.assertIsNone(job.limit)
        retry.run(send, "main", job)
        self.assertEqual(asked, ["main", SPARE, SPARE, SPARE])     # the spent model is not asked again

    def test_only_both_daily_quotas_stop_the_job_and_both_are_named(self):
        send, asked = stub(daily(), daily(), "never"); job = retry.Job()
        for _ in range(3):                                          # CrewAI asks three times; only the first may make calls
            with self.assertRaises(retry.DailyQuota) as c:
                retry.run(send, "main", job)
        self.assertEqual((asked, job.calls), (["main", SPARE], 2))
        self.assertIn(f"main and {SPARE}", str(c.exception))
        self.assertEqual((job.report()["limit"], job.report()["spent"]), ("gemini-day", ["main", SPARE]))
        later = retry.Job()
        self.assertRaises(retry.DailyQuota, retry.run, send, "main", later)
        self.assertEqual((len(asked), later.calls, later.spent), (2, 0, ["main", SPARE]))

    def test_a_spent_model_is_asked_again_after_midnight_pacific(self):
        retry.spend("main")
        self.assertTrue(retry.spent("main"))
        with mock.patch.object(retry.time, "time", lambda now=time.time(): now + 25.1 * 3600):
            self.assertFalse(retry.spent("main"))

    def test_a_refused_main_model_and_a_spent_fallback_are_not_a_day_without_gemini(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "1"}):
            send, asked = stub(error(503), daily()); job = retry.Job()
            self.assertRaises(errors.APIError, retry.run, send, "main", job)
        self.assertEqual((asked, job.limit), (["main", SPARE], "gemini-rate"))

    def test_a_failed_job_makes_no_further_call(self):
        send, asked = stub(error(403), "never"); job = retry.Job()
        for _ in range(2):
            self.assertRaises(errors.APIError, retry.run, send, "main", job)
        self.assertEqual(asked, ["main"])

    def test_the_two_defaults_never_become_the_same_model(self):
        for main, other in (("", "gemini-3.8-flash"), ("gemini-3.5-flash-lite", "gemini-3.8-flash"), ("gemini-3.8-flash", "gemini-3.5-flash-lite")):
            with mock.patch.dict(os.environ, {"FOCUSFLOW_MODEL": main, "FOCUSFLOW_FALLBACK_MODEL": ""}):
                self.assertEqual(retry.FALLBACK(), other)

    def test_at_most_three_retries_and_one_fallback_and_the_limit_is_recorded(self):
        send, asked = stub(*[error(429)] * 6)
        job = retry.Job()
        with self.assertRaises(errors.APIError):
            retry.run(send, "main", job)
        self.assertEqual(asked, ["main"] * 4 + [SPARE]); self.assertEqual(job.retries, 4); self.assertEqual(job.report()["limit"], "gemini-rate")

    def test_the_service_names_whose_limit_it_was(self):
        import service
        job = retry.Job(); job.limit = "gemini-day"
        e = service.failed("Summary", error(429), job)
        self.assertEqual((e.status_code, e.headers["x-agent-limit"]), (429, "gemini-day"))
        e = service.failed("Summary", error(429), retry.Job())
        self.assertEqual(e.headers["x-agent-limit"], "gemini-rate")
        self.assertNotIn("x-agent-limit", service.failed("Summary", error(500), retry.Job()).headers)

    def test_each_attempt_is_recorded_with_its_outcome_and_model(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "2"}):
            send, _ = stub(error(503), error(429), httpx.ReadTimeout("slow"))
            job = retry.Job()
            self.assertRaises(httpx.ReadTimeout, retry.run, send, "main", job)
        self.assertEqual([(a["outcome"], a["model"]) for a in job.attempts], [("503", "main"), ("429", "main"), ("timeout", SPARE)])
        self.assertTrue(all(a["seconds"] >= 0 for a in job.attempts))
        send, _ = stub(httpx.ConnectError("refused"))
        job = retry.Job()
        self.assertRaises(httpx.ConnectError, retry.run, send, "main", job)
        self.assertEqual(job.attempts[-1]["outcome"], "no connection")

    def test_a_job_stopped_while_waiting_records_one_timeout(self):
        import service
        job, go = retry.Job(), threading.Event()
        worker = threading.Thread(target=retry.run, args=(lambda m: go.wait(5), "main", job))
        worker.start()
        while job._open is None:
            time.sleep(0.005)
        time.sleep(0.15)
        sent = json.loads(service.too_slow("Summary", job).headers["x-agent-call"])
        go.set()
        worker.join()                                               # the call left behind ends later and adds nothing
        self.assertEqual([(a["outcome"], a["model"]) for a in sent["attempts"]], [("timeout", "main")])
        self.assertGreaterEqual(sent["attempts"][0]["seconds"], 0.1)
        self.assertEqual(len(job.attempts), 1)

    def test_a_cancelled_call_is_recorded_as_a_timeout(self):
        job = retry.Job()

        async def slow(model):
            await asyncio.sleep(5)

        async def go():
            await asyncio.wait_for(retry.arun(slow, "main", job), 0.05)
        self.assertRaises(asyncio.TimeoutError, asyncio.run, go())
        self.assertEqual([a["outcome"] for a in job.attempts], ["timeout"])

    def test_the_backoff_grows_and_varies(self):
        with mock.patch.dict(os.environ, {"GEMINI_RETRY_BASE_MS": ""}):
            for n, top in ((1, 4), (2, 12), (3, 30)):
                seen = {retry.backoff(n) for _ in range(50)}
                self.assertTrue(all(top * .75 <= w <= top for w in seen) and len(seen) > 1, n)

    def test_a_busy_model_is_waited_for_at_most_a_minute_then_the_fallback_has_a_whole_call(self):
        for code in (500, 429):
            waits, clock = [], [1000.0]
            def sleep(w):
                waits.extend([w] if w else []); clock[0] += w
            def send(model):
                clock[0] += 4                                          # as recorded: a 503 after 4 seconds
                return replies.pop(0)(model)
            def refuse(model): raise error(code)
            replies = [refuse] * 4 + [lambda model: (model, left())]
            job = None
            with mock.patch.dict(os.environ, {"GEMINI_RETRY_BASE_MS": ""}), mock.patch.object(retry.time, "sleep", sleep), mock.patch.object(retry.time, "monotonic", lambda: clock[0]):
                job = retry.Job(150 + 90, 150); left = lambda: job.deadline - clock[0] + 4
                model, seconds = retry.run(send, "main", job)
            self.assertEqual((model, len(waits)), (SPARE, 3), code); self.assertEqual(waits, sorted(waits))
            self.assertTrue(30 <= sum(waits) <= 60, waits); self.assertGreaterEqual(seconds, 150)

    def test_a_timeout_is_not_repeated_at_the_same_size(self):
        class ReadTimeout(Exception): pass
        ReadTimeout.__name__ = "TimeoutException"
        asked, job = [], retry.Job(240, 150)
        def send(model): asked.append(model); raise ReadTimeout()
        for _ in range(3):
            self.assertRaises(ReadTimeout, retry.run, send, "main", job)
        self.assertEqual((asked, job.attempts[0]["outcome"]), (["main"], "timeout"))

    def test_status_shows_the_attempt_being_waited_for(self):
        job, seen = retry.Job(), []
        with mock.patch.object(retry.time, "sleep", lambda _: seen.append(job.status())):
            send, _ = stub(error(503), error(500), "ok")
            retry.run(send, "main", job)
        self.assertEqual(seen, [{"status": "retrying", "attempt": 2, "of": 4}, {"status": "retrying", "attempt": 3, "of": 4}])

    def test_a_stopped_job_makes_no_call(self):
        job = retry.Job()
        job.stopped = True
        send, asked = stub("ok")
        self.assertRaises(TimeoutError, retry.run, send, "main", job)
        self.assertEqual(asked, [])

    def test_the_async_form_follows_the_same_rules(self):
        send, asked = stub(error(503), error(503), "ok")

        async def asend(model):
            return send(model)
        self.assertEqual(asyncio.run(retry.arun(asend, "main")), "ok")
        self.assertEqual(len(asked), 3)


class FakeGemini(BaseHTTPRequestHandler):
    script, paths, sent, answers, finish, delays = [], [], [], [], "STOP", []

    def do_POST(self):
        FakeGemini.sent.append(json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}"))
        FakeGemini.paths.append(self.path)
        if FakeGemini.delays:
            time.sleep(FakeGemini.delays.pop(0))
        code = FakeGemini.script.pop(0) if FakeGemini.script else 200
        text = FakeGemini.answers.pop(0) if FakeGemini.answers and code == 200 else "Thought: I now know the final answer\nFinal Answer: {}"
        body = ({"candidates": [{"content": {"role": "model", "parts": [{"text": text}]}, "finishReason": FakeGemini.finish}]} if code == 200
                else {"error": {"code": code, "message": "stub", "status": "STUB"}})
        if code == "daily":
            code, body = 429, {"error": {"code": 429, "message": "Quota exceeded for GenerateRequestsPerDayPerProjectPerModel", "status": "RESOURCE_EXHAUSTED"}}
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


class BothFrameworks(unittest.TestCase):
    """The wrapping reaches the real SDK call under CrewAI and under AutoGen."""

    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeGemini)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.env = mock.patch.dict(os.environ, {**QUICK, "GEMINI_API_KEY": "stand-in", "GEMINI_VERTEX_EXPRESS": "", "GEMINI_API_BASE": f"http://127.0.0.1:{cls.server.server_address[1]}"})
        cls.env.start()

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        FakeGemini.script, FakeGemini.paths, FakeGemini.sent, FakeGemini.answers = [], [], [], []
        retry._spent.clear()
        self.addCleanup(retry._spent.clear)
        import gemini
        main = mock.patch.object(gemini, "MODEL", retry.PRIMARY)     # whatever this machine's .env names
        main.start(); self.addCleanup(main.stop)

    def crew(self, job):
        import gemini
        return gemini.crew_llm(job).call("Say something.")

    def autogen(self, job):
        import gemini
        from autogen_core.models import UserMessage

        async def go():
            client = gemini.GeminiClient(job=job)
            try:
                return (await client.create([UserMessage(content="Say something.", source="t")])).content
            finally:
                await client.close()
        return asyncio.run(go())

    def test_503_500_200(self):
        for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
            FakeGemini.script, FakeGemini.paths, job = [503, 500], [], retry.Job()
            self.assertIn("Final Answer", call(job), name)
            self.assertEqual((len(FakeGemini.paths), job.calls, job.fallback), (3, 3, False), name)

    def test_an_answer_ended_at_the_output_limit_is_counted(self):
        for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
            job = retry.Job()
            with mock.patch.object(FakeGemini, "finish", "MAX_TOKENS"):
                call(job)
            self.assertEqual(job.report().get("cut"), 1, name)
            job = retry.Job()
            call(job)
            self.assertNotIn("cut", job.report(), name)

    def test_the_fallback_model_is_the_one_asked(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "4"}):
            for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
                FakeGemini.script, FakeGemini.paths, job = [503] * 2, [], retry.Job()
                call(job)
                self.assertEqual(len(FakeGemini.paths), 3, name)
                self.assertIn(SPARE, FakeGemini.paths[-1], name)
                self.assertTrue(job.fallback, name)

    def test_an_upload_goes_on_with_the_second_model_and_pauses_only_when_both_are_spent(self):
        import service
        from fastapi.testclient import TestClient
        FakeGemini.script, FakeGemini.answers = ["daily"], [json.dumps({"summary": "s", "outline": [{"heading": "h", "points": ["p"]}]}), json.dumps({"cards": [{"topic": "T", "q": "q?", "a": "a"}], "mcqs": []})]
        with mock.patch.object(service, "TOKEN", lambda: ""):
            ask = lambda: TestClient(service.app).post("/summarise", json={"text": "x" * 300, "check": False})
            r = ask()
            self.assertEqual((r.status_code, len(FakeGemini.paths), json.loads(r.headers["x-agent-call"])["fallback"]), (200, 3, True))     # the refusal, then both agents on the second model
            FakeGemini.script = ["daily"]
            r = ask()
            self.assertEqual((r.status_code, r.headers["x-agent-limit"], len(FakeGemini.paths)), (429, "gemini-day", 4))     # the main model was not asked again
            self.assertEqual(json.loads(r.headers["x-agent-call"])["spent"], [retry.PRIMARY, retry.SECOND])
            self.assertEqual((ask().status_code, len(FakeGemini.paths)), (429, 4))

    def test_crewai_does_not_repeat_a_failed_job(self):
        import service
        from fastapi.testclient import TestClient
        FakeGemini.script = [503] * 20
        with mock.patch.object(service, "TOKEN", lambda: ""):
            self.assertEqual(TestClient(service.app).post("/summarise", json={"text": "x" * 300}).status_code, 502)
        self.assertEqual(len(FakeGemini.paths), 3)

    def test_an_80_second_answer_is_used_and_a_120_second_one_is_a_timeout_of_its_own(self):
        """Times are a fortieth of the real ones: the limit for this call is taken as 90 seconds, here 2.25."""
        import gemini, service
        from fastapi.testclient import TestClient
        good = json.dumps({"cards": [{"topic": "T", "q": "q?", "a": "a"}], "mcqs": []})
        got = []
        with mock.patch.object(service, "TOKEN", lambda: ""), mock.patch.object(gemini, "call_seconds", lambda chars: 2.25):
            for seconds in (80, 120, 1):
                FakeGemini.delays, FakeGemini.answers = [seconds / 40], [good]
                r = TestClient(service.app).post("/quiz", json={"text": "x" * 300, "points": {}})
                got.append((r.status_code, [a["outcome"] for a in json.loads(r.headers["x-agent-call"]).get("attempts", [])]))
                time.sleep(0.9)      # let the stand-in finish the answer nobody is waiting for
        self.assertEqual(got, [(200, ["200"]), (502, ["timeout"]), (200, ["200"])])

    def test_403_is_asked_once(self):
        for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
            FakeGemini.script, FakeGemini.paths = [403], []
            self.assertRaises(Exception, call, retry.Job())
            self.assertEqual(len(FakeGemini.paths), 1, name)

    def test_the_whole_summarise_job_does_not_run_a_refused_task_again(self):
        import service
        FakeGemini.script = [403] * 6
        self.assertRaises(Exception, service.crew_run, service.Material(text="x" * 300), retry.Job())
        self.assertEqual(len(FakeGemini.paths), 1)

    SUMMARY = {"summary": "S", "outline": [{"heading": "Heat", "points": ["Heat {flows} down"]}], "tree": [], "prequestions": ["Why?"]}
    QUIZ = {"cards": [{"topic": "T", "q": "Q", "a": "A"}], "mcqs": []}

    def test_an_upload_is_two_capped_and_shaped_requests_and_the_quiz_gets_the_key_points(self):
        import service, safety
        from schemas import CAPS, SUMMARY, QUIZ
        FakeGemini.answers = [json.dumps(self.SUMMARY), json.dumps(self.QUIZ)]
        job = retry.Job()
        out = service.crew_run(service.Material(text="{word} " * 25_000, cards=8, mcqs=4), job)
        self.assertEqual((out["summary"], out["prequestions"], out["cards"][0]["q"], job.calls), ("S", ["Why?"], "Q", 2))
        self.assertEqual((out["covered"], out["total"]), (safety.MODEL_WINDOW, 175_000))
        configs = [b["generationConfig"] for b in FakeGemini.sent]
        self.assertEqual([c["maxOutputTokens"] for c in configs], [CAPS["summariser"], CAPS["quiz"]])
        self.assertEqual([set(c["responseSchema"]["properties"]) for c in configs], [set(SUMMARY["properties"]), set(QUIZ["properties"])])
        first, second = (json.dumps(b) for b in FakeGemini.sent)
        self.assertNotIn("KEYPOINTS", first); self.assertIn("8 cards and 4 questions", second)
        self.assertRegex(second, r"BEGIN KEYPOINTS-.*Heat \{flows\} down.*END KEYPOINTS-.*BEGIN MATERIAL-.*\{word\}.*END MATERIAL-")
        self.assertEqual(second.count("Heat {flows} down"), 1)      # nothing of the first reply outside its fence
        self.assertNotIn("prequestions", second)

    def test_when_the_quiz_agent_fails_the_summary_is_kept_and_only_the_quiz_is_asked_for_again(self):
        import service
        from fastapi.testclient import TestClient
        api, body = TestClient(service.app), {"text": "x" * 300, "check": False}
        with mock.patch.object(service, "TOKEN", lambda: ""):
            for quiz_answers, script, status, reason in (([], [200, 403], 502, "403"), ([json.dumps({"cards": [], "mcqs": []})], [], 502, "200"), ([], [200, "daily", "daily"], 429, "429")):
                FakeGemini.answers, FakeGemini.script, FakeGemini.paths, FakeGemini.sent = [json.dumps(self.SUMMARY), *quiz_answers], list(script), [], []
                retry._spent.clear()
                r = api.post("/summarise", json=body)
                got, call = r.json(), json.loads(r.headers["x-agent-call"])
                self.assertEqual((r.status_code, got["completed"], got["kept"]["summary"], call["attempts"][-1]["outcome"]), (status, 1, "S", reason))
                self.assertNotIn("cards", got["kept"])
            self.assertEqual(r.headers["x-agent-limit"], "gemini-day")
            retry._spent.clear()
            FakeGemini.answers, FakeGemini.script, FakeGemini.sent = [json.dumps(self.QUIZ)], [], []
            r = api.post("/quiz", json={**body, "points": got["kept"]})
            self.assertEqual((r.status_code, sorted(r.json()), len(FakeGemini.sent)), (200, ["cards", "mcqs"], 1))
            self.assertIn("Heat {flows} down", json.dumps(FakeGemini.sent[0]))

    def test_a_summary_that_cannot_be_read_stops_before_the_quiz_is_paid_for(self):
        import service
        FakeGemini.answers = ["not JSON"]
        self.assertRaises(ValueError, service.crew_run, service.Material(text="x" * 300), retry.Job())
        self.assertEqual(len(FakeGemini.paths), 1)

    EXCHANGE = {"language": "Hindi", "days": [{"date": "2027-01-02", "minutes": 20, "places": 1, "tasks": []}],
                "weakTopics": [{"id": "t1", "topic": "Optics", "attempts": 3, "correct": 0, "accuracy": 0, "confidentErrors": 2, "days": "move them"}]}

    def test_the_exchange_is_two_short_calls_with_a_shape_for_each_answer(self):
        import service
        from fastapi.testclient import TestClient
        from schemas import CAPS
        FakeGemini.answers = [json.dumps({"topics": [{"id": "t1", "reason": "weak " * 30}]}), json.dumps({"order": [{"id": "t1", "date": "2027-01-02", "reason": "First."}]})]
        with mock.patch.object(service, "TOKEN", lambda: ""):
            r = TestClient(service.app).post("/explain-plan", json=self.EXCHANGE)
        self.assertEqual((r.status_code, r.json()), (200, {"found": [{"id": "t1", "reason": " ".join(["weak"] * 25)}], "order": [{"id": "t1", "date": "2027-01-02", "reason": "First."}]}))
        self.assertEqual((len(FakeGemini.paths), json.loads(r.headers["x-agent-call"])["calls"]), (2, 2))
        for sent, field in zip(FakeGemini.sent, ("topics", "order")):
            self.assertEqual((sent["generationConfig"]["maxOutputTokens"], list(sent["generationConfig"]["responseSchema"]["properties"])), (CAPS["note"], [field]))
            self.assertNotIn("move them", json.dumps(sent))
        self.assertIn("weak weak", json.dumps(FakeGemini.sent[1]))      # the Planner answers the Analyst

    def test_an_exchange_without_topics_or_without_an_order_is_a_failure(self):
        import service
        from fastapi.testclient import TestClient
        for answers in ([{"topics": []}, {"order": [{"id": "t1", "date": "2027-01-02", "reason": "First."}]}], [{"topics": [{"id": "t1", "reason": "Weak."}]}, {"order": "none"}]):
            FakeGemini.answers, FakeGemini.sent, FakeGemini.paths = [json.dumps(a) for a in answers], [], []
            with mock.patch.object(service, "TOKEN", lambda: ""):
                self.assertEqual(TestClient(service.app).post("/explain-plan", json=self.EXCHANGE).status_code, 502)

    def test_cards_are_tagged_in_one_call_with_known_units_only(self):
        import service
        from fastapi.testclient import TestClient
        from schemas import CAPS
        FakeGemini.answers = [json.dumps({"tags": [{"card": 0, "topicId": "u1"}, {"card": 1, "topicId": "invented"}, {"card": 9, "topicId": "u1"}, {"card": 0, "topicId": "u2"}]})]
        with mock.patch.object(service, "TOKEN", lambda: ""):
            r = TestClient(service.app).post("/tag", json={"topics": [{"id": "u1", "title": "Optics"}, {"id": "u2", "title": "Waves"}], "cards": [{"topic": "Lenses", "q": "?"}, {"topic": "Other", "q": "?"}]})
        self.assertEqual((r.status_code, r.json(), len(FakeGemini.paths)), (200, {"tags": [{"card": 0, "topicId": "u1"}]}, 1))
        config = FakeGemini.sent[0]["generationConfig"]
        self.assertEqual((config["maxOutputTokens"], "responseSchema" in config), (CAPS["tagger"], True))

    def tag(self, tagged, answers=(), script=()):
        """POST /tag for three cards, with a stand-in for what the local tagger is sure of."""
        import service
        from fastapi.testclient import TestClient
        FakeGemini.answers, FakeGemini.script, seen = list(answers), list(script), []

        async def local(units, cards):
            seen.append(units)
            return tagged
        with mock.patch.object(service, "TOKEN", lambda: ""), mock.patch.object(service.tagger, "tag", local):
            r = TestClient(service.app).post("/tag", json={"topics": [{"id": "u1", "title": "Optics", "topics": ["Lenses", 5]}, {"id": "u2", "title": "Waves"}],
                                                           "cards": [{"topic": "Lenses", "q": "?"}, {"topic": "Beats", "q": "?"}, {"topic": "Other", "q": "?"}]})
        self.assertEqual([u["topics"] for u in seen[0]], [["Lenses"], []])
        self.assertEqual(service.RUNNING, {})
        return r

    def test_cards_filed_locally_cost_no_call(self):
        sure = [{"card": i, "topicId": "u1"} for i in range(3)]
        r = self.tag(sure)
        self.assertEqual((r.status_code, r.json(), len(FakeGemini.paths), json.loads(r.headers["x-agent-call"])["calls"]), (200, {"tags": sure}, 0, 0))

    def test_no_model_client_is_made_for_local_filing(self):
        import service
        with mock.patch.object(service, "GeminiClient", side_effect=AssertionError("the model was called")):
            self.assertEqual(self.tag([{"card": i, "topicId": "u1"} for i in range(3)]).status_code, 200)

    def test_only_unsure_cards_go_to_the_model_and_it_cannot_change_the_others(self):
        r = self.tag([{"card": 0, "topicId": "u1"}], [json.dumps({"tags": [{"card": 0, "topicId": "u2"}, {"card": 1, "topicId": "u2"}, {"card": 2, "topicId": "unmapped"}]})])
        self.assertEqual((r.json(), len(FakeGemini.paths)), ({"tags": [{"card": 0, "topicId": "u1"}, {"card": 1, "topicId": "u2"}]}, 1))
        sent = json.dumps(FakeGemini.sent[0]["contents"])
        self.assertIn("Beats", sent)
        self.assertNotIn("Lenses", sent)      # neither the card filed here nor the topic lines of the syllabus

    def test_a_refused_fallback_keeps_the_local_tags_and_fails_without_any(self):
        r = self.tag([{"card": 0, "topicId": "u1"}], script=[403])
        self.assertEqual((r.status_code, r.json()), (200, {"tags": [{"card": 0, "topicId": "u1"}], "partial": True}))
        self.assertEqual(json.loads(r.headers["x-agent-call"])["calls"], 1)
        self.assertEqual(self.tag([], script=[403]).status_code, 502)

    def test_only_completed_calls_use_up_the_live_limit(self):
        with mock.patch.multiple(retry, _done=0, _tried=0, _flying=0), mock.patch.dict(os.environ, {"AGENTS_LIVE_CALL_LIMIT": "1"}):
            FakeGemini.script = [503, 503]
            self.crew(retry.Job())                                  # two refusals and one answer: one completed call
            self.assertRaises(Exception, self.autogen, retry.Job())
        self.assertEqual(len(FakeGemini.paths), 3)

    def test_attempts_have_their_own_cap(self):
        with mock.patch.multiple(retry, _done=0, _tried=0, _flying=0), mock.patch.dict(os.environ, {"AGENTS_LIVE_CALL_LIMIT": "5", "AGENTS_LIVE_ATTEMPT_LIMIT": "2"}):
            FakeGemini.script = [503, 503, 503]
            self.assertRaises(Exception, self.crew, retry.Job())
        self.assertEqual(len(FakeGemini.paths), 2)


if __name__ == "__main__":
    unittest.main()
