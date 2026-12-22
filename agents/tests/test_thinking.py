"""Every upload stage limits the model's thinking, and the study writer makes one pass. The SDK's calls are replaced, so no network is used."""
import json, os, sys, unittest
from types import SimpleNamespace
from unittest import mock
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fastapi.testclient import TestClient
from google.genai import models, files, types
import fixtures
import retry
import service

STUDY = {"summary": "S", "outline": [], "tree": [], "prequestions": [], "cards": [{"topic": "T", "q": "Q", "a": "A"}],
         "mcqs": [{"type": "mcq", "topic": "T", "q": "Q?", "options": ["a", "b", "c", "d"], "answer": 0, "explanation": "E"}]}
ANSWERS = {"study": STUDY, "solver": {"answers": [{"id": 0, "options": [0], "value": 0}]}, "tagger": {"tags": []}, "reading": {"pages": [{"page": 1, "text": "words"}]}}
MCQ = STUDY["mcqs"][0]


def answer(text):
    return types.GenerateContentResponse(candidates=[types.Candidate(content=types.Content(role="model", parts=[types.Part(text=text)] if text else []), finish_reason="STOP")])


class Thinking(unittest.TestCase):
    def setUp(self):
        self.sent, self.texts = [], []     # the settings of each request, and the answers still to be given
        env = mock.patch.dict(os.environ, {"GEMINI_API_KEY": "stand-in", "GEMINI_VERTEX_EXPRESS": "", "GEMINI_API_BASE": "http://127.0.0.1:9", "AGENTS_TOKEN": ""})
        env.start(); self.addCleanup(env.stop)
        retry._spent.clear()

        def send(_self, *, model, contents, config=None):
            self.sent.append(config)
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
        self.post("/summarise", ["study", "solver"], json={"text": "x" * 300})

    def test_check(self):
        self.post("/check", ["solver"], json={"mcqs": [MCQ]})

    def test_tag(self):
        self.post("/tag", ["tagger"], json={"topics": [{"id": "u1", "title": "Optics", "topics": ["Lenses"]}], "cards": [{"card": 0, "topic": "Lenses", "q": "Q"}]})

    def test_read_pages(self):
        self.post("/read-pages?ext=pdf&pages=1", ["reading"], content=fixtures.text_pdf(["words on a page"]))

    def test_the_study_writer_has_one_iteration(self):
        with mock.patch.object(service, "Agent", wraps=service.Agent) as agent, mock.patch.object(service, "Task"), mock.patch.object(service, "Crew") as crew:
            crew.return_value.kickoff.return_value = SimpleNamespace(tasks_output=[SimpleNamespace(raw=json.dumps(STUDY))])
            service.crew_run(service.Material(text="x" * 300))
        self.assertEqual(agent.call_args.kwargs["max_iter"], 1)

    def test_an_empty_answer_is_not_asked_for_again(self):
        self.texts = ["", json.dumps(STUDY)]
        r = self.api.post("/summarise", json={"text": "x" * 300})
        self.assertEqual((r.status_code, len(self.sent)), (502, 1), r.text)


if __name__ == "__main__":
    unittest.main()
