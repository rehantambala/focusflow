"""Every upload stage limits the model's thinking, and the Summariser and the Quiz agent make one pass each. The SDK's calls are replaced, so no network is used."""
import json, os, sys, unittest
from unittest import mock
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import no_telemetry  # before anything that loads CrewAI
from fastapi.testclient import TestClient
from google.genai import errors, models, files, types
import fixtures
import retry
import service

STUDY = {"summary": "S", "outline": [], "tree": [], "prequestions": [], "cards": [{"topic": "T", "q": "Q", "a": "A"}],
         "mcqs": [{"type": "mcq", "topic": "T", "q": "Q?", "options": ["a", "b", "c", "d"], "answer": 0, "explanation": "E"}]}
SUMMARY, QUIZ = {k: STUDY[k] for k in ("summary", "outline", "tree", "prequestions")}, {k: STUDY[k] for k in ("cards", "mcqs")}
ANSWERS = {"summariser": SUMMARY, "quiz": QUIZ, "solver": {"answers": [{"id": 0, "options": [0], "value": 0}]}, "tagger": {"tags": []}, "reading": {"pages": [{"page": 1, "text": "words"}]}}
MCQ = STUDY["mcqs"][0]
BUSY, REFUSED = (503, "busy"), (400, "Thinking level MINIMAL is not supported for this model.")


def answer(text):
    return types.GenerateContentResponse(candidates=[types.Candidate(content=types.Content(role="model", parts=[types.Part(text=text)] if text else []), finish_reason="STOP")])


class Thinking(unittest.TestCase):
    def setUp(self):
        self.sent, self.texts, self.asked, self.errors = [], [], [], []     # the settings and model of each request, the answers still to be given, and the errors to send first
        env = mock.patch.dict(os.environ, {"GEMINI_API_KEY": "stand-in", "GEMINI_VERTEX_EXPRESS": "", "GEMINI_API_BASE": "http://127.0.0.1:9", "AGENTS_TOKEN": "",
                                           "FOCUSFLOW_MODEL": "", "FOCUSFLOW_FALLBACK_MODEL": "spare", "FOCUSFLOW_MAX_ATTEMPTS": "1"})
        env.start(); self.addCleanup(env.stop)
        retry._spent.clear()

        def send(_self, *, model, contents, config=None):
            self.sent.append(config); self.asked.append(model)
            if self.errors:
                code, message = self.errors.pop(0)
                raise errors.APIError(code, {"error": {"message": message}})
            return answer(self.texts.pop(0))

        async def asend(_self, *, model, contents, config=None):
            return send(_self, model=model, contents=contents, config=config)

        async def upload(_self, **kw):
            return types.File(name="files/stand-in")

        async def delete(_self, **kw):
            return None

        async def no_local_tags(units, cards):
            return []
        for target, name, fake in ((models.Models, "generate_content", send), (models.AsyncModels, "generate_content", asend),
                                   (files.AsyncFiles, "upload", upload), (files.AsyncFiles, "delete", delete), (service.tagger, "tag", no_local_tags)):
            p = mock.patch.object(target, name, fake)
            p.start(); self.addCleanup(p.stop)
        self.api = TestClient(service.app)

    def post(self, path, stages, **kw):
        self.sent, self.texts = [], [json.dumps(ANSWERS[s]) for s in stages]
        r = self.api.post(path, **kw)
        self.assertEqual(r.status_code, 200, f"{path}: {r.text}")
        self.assertEqual(len(self.sent), len(stages), path)
        for stage, config in zip(stages, self.sent):
            self.assertIsNotNone(config.thinking_config, f"{path}: the {stage} request does not limit thinking")
            self.assertEqual(config.thinking_config.thinking_level, types.ThinkingLevel.MINIMAL, f"{path}: {stage}")
            self.assertEqual(config.max_output_tokens, service.CAPS[stage], f"{path}: {stage}")

    def test_summarise_and_its_check(self):
        self.post("/summarise", ["summariser", "quiz", "solver"], json={"text": "x" * 300})

    def test_quiz(self):
        self.post("/quiz", ["quiz"], json={"text": "x" * 300, "points": SUMMARY})

    def test_check(self):
        self.post("/check", ["solver"], json={"mcqs": [MCQ]})

    def test_tag(self):
        self.post("/tag", ["tagger"], json={"topics": [{"id": "u1", "title": "Optics", "topics": ["Lenses"]}], "cards": [{"card": 0, "topic": "Lenses", "q": "Q"}]})

    def test_read_pages(self):
        self.post("/read-pages?ext=pdf&pages=1", ["reading"], content=fixtures.text_pdf(["words on a page"]))

    def test_each_agent_has_one_iteration(self):
        self.texts = [json.dumps(SUMMARY), json.dumps(QUIZ)]
        with mock.patch.object(service, "Agent", wraps=service.Agent) as agent:
            service.crew_run(service.Material(text="x" * 300))
        self.assertEqual([(c.kwargs["role"], c.kwargs["max_iter"]) for c in agent.call_args_list], [("Summariser", 1), ("Quiz agent", 1)])

    PATHS = (("/quiz", "quiz", {"json": {"text": "x" * 300, "points": SUMMARY}}), ("/check", "solver", {"json": {"mcqs": [MCQ]}}),
             ("/tag", "tagger", {"json": {"topics": [{"id": "u1", "title": "Optics", "topics": ["Lenses"]}], "cards": [{"card": 0, "topic": "Lenses", "q": "Q"}]}}),
             ("/read-pages?ext=pdf&pages=1", "reading", {"content": fixtures.text_pdf(["words on a page"])}))

    def ask_failing(self, path, stage, kw, *first):
        self.sent, self.asked, self.errors, self.texts = [], [], list(first), [json.dumps(ANSWERS[stage])]
        retry._spent.clear()
        return self.api.post(path, **kw)

    def levels(self):
        return [c.thinking_config and c.thinking_config.thinking_level for c in self.sent]

    def test_the_fallback_request_keeps_the_thinking_limit(self):
        for path, stage, kw in self.PATHS:
            r = self.ask_failing(path, stage, kw, BUSY)
            self.assertEqual((r.status_code, self.asked), (200, [service.MODEL, "spare"]), f"{path}: {r.text}")
            self.assertEqual(self.levels(), [types.ThinkingLevel.MINIMAL] * 2, path)

    def test_a_fallback_that_refuses_the_thinking_limit_is_asked_once_without_it(self):
        for path, stage, kw in self.PATHS:
            r = self.ask_failing(path, stage, kw, BUSY, REFUSED)
            self.assertEqual((r.status_code, self.asked), (200, [service.MODEL, "spare", "spare"]), f"{path}: {r.text}")
            self.assertEqual(self.levels(), [types.ThinkingLevel.MINIMAL] * 2 + [None], path)
            self.assertEqual(self.sent[2].max_output_tokens, service.CAPS[stage], path)

    def test_no_other_error_is_retried_without_it(self):
        path, stage, kw = self.PATHS[3]
        for errors_sent, asked in (((BUSY, (400, "Invalid page range.")), 2), ((BUSY, (503, REFUSED[1])), 2),
                                   ((REFUSED,), 1), ((BUSY, REFUSED, REFUSED), 3)):     # the third: from the main model; the last: only once
            r = self.ask_failing(path, stage, kw, *errors_sent)
            self.assertEqual((r.status_code, len(self.sent)), (502, asked), f"{errors_sent}: {r.text}")

    def test_an_empty_answer_is_asked_for_once_more(self):
        self.texts = ["", json.dumps(SUMMARY), json.dumps(QUIZ)]
        r = self.api.post("/summarise", json={"text": "x" * 300, "check": False})
        self.assertEqual((r.status_code, len(self.sent)), (200, 3), r.text)
        self.assertEqual(self.sent[0], self.sent[1])
        self.assertEqual(self.asked[0], self.asked[1])

    def test_two_empty_answers_are_not_a_setup_problem(self):
        for path, stage, kw in (self.PATHS[0], self.PATHS[3]):
            self.sent, self.texts = [], ["", "", json.dumps(ANSWERS[stage])]
            r = self.api.post(path, **kw)
            self.assertEqual((r.status_code, len(self.sent)), (502, 2), f"{path}: {r.text}")
            call = json.loads(r.headers["x-agent-call"])
            self.assertNotIn("setup", call, path)
            self.assertEqual([a["outcome"] for a in call["attempts"]], ["empty", "empty"], path)

if __name__ == "__main__":
    unittest.main()
