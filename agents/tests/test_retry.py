"""Retries and the fallback model, with stand-ins: first a stub in place of the call, then a local server in place of Gemini for both frameworks.
No key or network is used. Run from the agents folder:  python -m unittest discover -s tests -v"""
import asyncio, json, os, sys, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from google.genai import errors
import retry

QUICK = {"GEMINI_RETRY_BASE_MS": "1", "FOCUSFLOW_MAX_ATTEMPTS": "", "FOCUSFLOW_FALLBACK_MODEL": ""}


class Reply:
    def __init__(self, headers):
        self.headers = headers


def error(code, headers=None):
    return errors.APIError(code, {"error": {"code": code, "message": "stub", "status": "STUB"}}, Reply(headers or {}))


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
    def test_503_503_200_succeeds(self):
        send, asked = stub(error(503), error(503), "ok")
        job = retry.Job()
        self.assertEqual(retry.run(send, "main", job), "ok")
        self.assertEqual(asked, ["main"] * 3)
        self.assertEqual(job.report(), {"calls": 3, "retries": 2, "fallback": False, "model": "main"})
        self.assertEqual(job.status(), {"status": "running"})

    def test_four_503s_then_the_fallback(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "4"}):
            send, asked = stub(*[error(503)] * 4, "ok")
            job = retry.Job()
            self.assertEqual(retry.run(send, "main", job), "ok")
        self.assertEqual(asked, ["main"] * 4 + ["gemini-3.5-flash-lite"])
        self.assertEqual(job.report(), {"calls": 5, "retries": 4, "fallback": True, "model": "gemini-3.5-flash-lite"})

    def test_at_most_eight_attempts_and_one_fallback(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "50", "FOCUSFLOW_FALLBACK_MODEL": "spare"}):
            send, asked = stub(*[error(503)] * 9)
            self.assertRaises(errors.APIError, retry.run, send, "main", retry.Job())
        self.assertEqual(asked, ["main"] * 8 + ["spare"])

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
        self.assertEqual(asked, ["main", "gemini-3.5-flash-lite"])

    def test_the_backoff_grows_and_varies(self):
        with mock.patch.dict(os.environ, {"GEMINI_RETRY_BASE_MS": "1000"}):
            for n, top in ((1, 1), (2, 2), (3, 4), (8, retry.MAX_WAIT)):
                seen = {retry.backoff(n) for _ in range(50)}
                self.assertTrue(all(top / 2 <= w <= top for w in seen) and len(seen) > 1, n)

    def test_status_shows_the_attempt_being_waited_for(self):
        job, seen = retry.Job(), []
        with mock.patch.object(retry.time, "sleep", lambda _: seen.append(job.status())):
            send, _ = stub(error(503), error(503), "ok")
            retry.run(send, "main", job)
        self.assertEqual(seen, [{"status": "retrying", "attempt": 2, "of": 8}, {"status": "retrying", "attempt": 3, "of": 8}])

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
    script, paths = [], []

    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        FakeGemini.paths.append(self.path)
        code = FakeGemini.script.pop(0) if FakeGemini.script else 200
        body = ({"candidates": [{"content": {"role": "model", "parts": [{"text": "Thought: I now know the final answer\nFinal Answer: {}"}]}, "finishReason": "STOP"}]} if code == 200
                else {"error": {"code": code, "message": "stub", "status": "STUB"}})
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
        FakeGemini.script, FakeGemini.paths = [], []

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

    def test_503_503_200(self):
        for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
            FakeGemini.script, FakeGemini.paths, job = [503, 503], [], retry.Job()
            self.assertIn("Final Answer", call(job), name)
            self.assertEqual((len(FakeGemini.paths), job.calls, job.fallback), (3, 3, False), name)

    def test_the_fallback_model_is_the_one_asked(self):
        with mock.patch.dict(os.environ, {"FOCUSFLOW_MAX_ATTEMPTS": "4"}):
            for name, call in (("crewai", self.crew), ("autogen", self.autogen)):
                FakeGemini.script, FakeGemini.paths, job = [503] * 4, [], retry.Job()
                call(job)
                self.assertEqual(len(FakeGemini.paths), 5, name)
                self.assertIn("gemini-3.5-flash-lite", FakeGemini.paths[-1], name)
                self.assertTrue(job.fallback, name)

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


if __name__ == "__main__":
    unittest.main()
