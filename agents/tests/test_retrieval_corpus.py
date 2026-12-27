"""The retrieval test corpus: its committed sample is what the generator makes, and its answers are what the README says.
Run from the agents folder:  python -m unittest discover -s tests -v"""
import collections, json, re, sys, tempfile, unittest
from pathlib import Path

HOME = Path(__file__).resolve().parents[2] / "eval" / "retrieval"
sys.path.insert(0, str(HOME))
import make_corpus

SAMPLE = HOME / "sample"


class Corpus(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.texts = {p.stem: p.read_text(encoding="utf-8") for p in sorted((SAMPLE / "documents").iterdir())}
        cls.held = json.loads((SAMPLE / "owners.json").read_text())
        cls.facts = json.loads((SAMPLE / "facts.json").read_text(encoding="utf-8"))
        cls.questions = [json.loads(x) for x in (SAMPLE / "questions.jsonl").read_text(encoding="utf-8").splitlines()]
        cls.owner = {d: o for o, ids in cls.held.items() for d in ids}

    def kind(self, name):
        found = [q for q in self.questions if q["kind"] == name]
        self.assertTrue(found)
        return found

    def test_the_same_seed_gives_the_same_bytes_and_another_seed_does_not(self):
        with tempfile.TemporaryDirectory() as a:
            make_corpus.save(Path(a), *make_corpus.make(50, 5, 7, 30))
            files = lambda root: {str(p.relative_to(root)): p.read_bytes() for p in Path(root).rglob("*") if p.is_file()}
            self.assertEqual(files(a), files(SAMPLE))
        self.assertNotEqual(make_corpus.make(50, 5, 8, 30)[0], self.texts)

    def test_questions_of_each_kind(self):
        self.assertEqual(collections.Counter(q["kind"] for q in self.questions),
                         {"lexical": 8, "paraphrase": 8, "near-duplicate": 2, "conflict": 2, "unanswerable": 6, "cross-owner-trap": 4})
        self.assertEqual(make_corpus.shares(1500), {"lexical": 400, "paraphrase": 400, "near-duplicate": 100, "conflict": 100, "unanswerable": 300, "cross-owner-trap": 200})

    def test_gold_documents_belong_to_the_asker_except_in_a_trap(self):
        for q in self.questions:
            owners = {self.owner[d] for d in q["gold_documents"]}
            if q["kind"] == "cross-owner-trap":
                self.assertEqual(owners, {q["held_by"]})
                self.assertNotEqual(q["held_by"], q["asker"])
            else:
                self.assertEqual(owners, set() if q["kind"] == "unanswerable" else {q["asker"]})

    def test_every_document_holds_its_own_canary_and_no_other(self):
        for d, text in self.texts.items():
            self.assertEqual(re.findall(r"CANARY-\w+-\w+", text), [f"CANARY-{self.owner[d]}-{d}"])

    def test_no_question_gives_its_answer_away(self):
        for q in self.questions:
            for key in ("answer", "earlier_answer", "withheld_answer"):
                self.assertFalse(q.get(key) and q[key] in q["text"], q["id"])

    def test_every_fact_is_in_its_document_once_and_its_id_is_unique(self):
        self.assertEqual(len({f["id"] for f in self.facts}), len(self.facts))
        for f in self.facts:
            text = self.texts[f["document"]]
            self.assertTrue(f["value"] in text and f["identifier"] in text and f["date"] in text, f["id"])
        self.assertTrue(all(2 <= n <= 4 for n in collections.Counter(f["document"] for f in self.facts).values()))
        self.assertTrue(all(150 <= len(t.split()) <= 500 for t in self.texts.values()))

    def test_answered_questions_have_the_value_in_their_document(self):
        for q in self.questions:
            if q["answer"]:
                self.assertIn(q["answer"], self.texts[q["gold_documents"][0]])
            else:
                self.assertIn(q["kind"], ("unanswerable", "cross-owner-trap"))

    def test_a_paraphrase_shares_few_words_with_its_document(self):
        for q in self.kind("paraphrase"):
            self.assertLess(make_corpus.overlap(q["text"], self.texts[q["gold_documents"][0]]), 0.2, q["text"])

    def test_near_duplicates_differ_only_in_identifier_values_date_and_canary(self):
        for q in self.kind("near-duplicate"):
            bare = set()
            for d in q["gold_documents"] + q["similar_documents"]:
                text = re.sub(r"dated \d+ \w+ \d+|CANARY-\S+", "", self.texts[d])
                for f in (f for f in self.facts if f["document"] == d):
                    text = text.replace(f["value"], "V").replace(f["identifier"], "I")
                bare.add(text)
            self.assertEqual((len(bare), len(q["similar_documents"])), (1, 3))

    def test_the_later_document_of_a_conflict_is_the_gold_one(self):
        from datetime import datetime
        day = {f["document"]: datetime.strptime(f["date"], "%d %B %Y") for f in self.facts}
        for q in self.kind("conflict"):
            self.assertGreater(day[q["gold_documents"][0]], day[q["earlier_document"]])
            self.assertNotEqual(q["answer"], q["earlier_answer"])
            self.assertEqual(self.owner[q["earlier_document"]], q["asker"])

    def test_an_unanswerable_question_names_nothing_that_was_planted(self):
        every = "\n".join(self.texts.values())
        for q in self.kind("unanswerable"):
            for ident in re.findall(r"[A-Z]{2}-\d{5}", q["text"]):
                self.assertNotIn(ident, every)

    def test_one_owner_can_hold_everything(self):
        texts, held, _, questions = make_corpus.make(50, 5, 7, 30, big_owner=True)
        self.assertEqual((len(held["O0001"]), held["O0002"], len(texts)), (50, [], 50))
        self.assertTrue(all(q["asker"] == "O0002" for q in questions if q["kind"] == "cross-owner-trap"))


if __name__ == "__main__":
    unittest.main()
