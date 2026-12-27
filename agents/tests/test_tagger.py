"""The local topic tagger with a stand-in for the sentence model: nothing is downloaded and no model is called.
Run from the agents folder:  python -m unittest discover -s tests -v"""
import asyncio, os, sys, time, unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import numpy as np
import tagger

WORDS = ["lens", "mirror", "refraction", "wave", "sound", "beats", "sitar"]
UNITS = [{"id": "u1", "title": "Optics", "topics": ["Lens, mirror and refraction"]}, {"id": "u2", "title": "Waves", "topics": ["Wave, sound and beats"]}]


def stand_in(texts):
    """A text's vector marks the known words in it; a text with none points away from every unit."""
    v = np.array([[int(w in t.lower()) for w in WORDS] + [0 if any(w in t.lower() for w in WORDS) else 1] for t in texts], np.float32)
    return v / np.linalg.norm(v, axis=1, keepdims=True)


def card(i, topic, q="?"):
    return {"card": i, "topic": topic, "q": q}


class Threads(unittest.TestCase):
    def test_the_model_uses_at_most_four_threads(self):
        """More threads cost processor time and give the same vectors no sooner (docs/retrieval-latency.md)."""
        import huggingface_hub, onnxruntime, tokenizers
        with mock.patch.object(onnxruntime, "InferenceSession") as session, mock.patch.object(huggingface_hub, "hf_hub_download", return_value="file"), mock.patch.object(tokenizers, "Tokenizer"):
            for cores, threads in ((10, 4), (2, 2), (None, 1)):
                with mock.patch.object(os, "cpu_count", return_value=cores):
                    tagger.load()
                self.assertEqual(session.call_args.args[1].intra_op_num_threads, threads)


class Tagger(unittest.TestCase):
    def setUp(self):
        tagger._units.clear()
        for p in (mock.patch.multiple(tagger, _embed=None, _failed_at=None, FLOOR=0.5), mock.patch.dict(os.environ, {"LOCAL_TAGGER": "", "LOCAL_TAGGER_SECONDS": "5"}), mock.patch("sys.stderr")):
            p.start(); self.addCleanup(p.stop)
        loader = mock.patch.object(tagger, "load", side_effect=lambda: stand_in)
        self.load = loader.start(); self.addCleanup(loader.stop)

    def tag(self, cards, units=UNITS):
        return asyncio.run(tagger.tag(units, cards))

    def test_a_clear_card_is_filed_and_an_unclear_one_is_left(self):
        cards = [card(0, "Lens"), card(3, "Beats"), card(4, "Lens and beats"), card(5, "Mughal history"), card(6, "Sitar")]
        self.assertEqual(self.tag(cards), [{"card": 0, "topicId": "u1"}, {"card": 3, "topicId": "u2"}])

    def test_both_thresholds_count(self):
        self.assertTrue(tagger.sure({"lead": tagger.MARGIN, "score": tagger.FLOOR}))
        self.assertFalse(tagger.sure({"lead": tagger.MARGIN - 0.001, "score": 1}))
        self.assertFalse(tagger.sure({"lead": 1, "score": tagger.FLOOR - 0.001}))

    def test_the_model_and_the_units_are_prepared_once(self):
        calls = []
        self.load.side_effect = lambda: lambda texts: calls.append(len(texts)) or stand_in(texts)
        self.tag([card(0, "Lens")]); first = len(calls); self.tag([card(0, "Beats")])
        self.assertEqual((self.load.call_count, first, len(calls)), (1, 4, 6))   # two sets of unit texts once, then two for each request

    def test_a_syllabus_in_any_script_is_divided_into_phrases(self):
        self.assertEqual(tagger.phrases(["Lens, mirror and refraction", "लेंस, दर्पण"]), ["Lens", "mirror", "refraction", "लेंस", "दर्पण"])
        self.assertEqual(tagger.phrases(["pH"]), ["pH"])

    def test_a_failed_load_leaves_every_card_and_is_not_repeated_at_once(self):
        self.load.side_effect = OSError("no connection")
        self.assertEqual((self.tag([card(0, "Lens")]), self.tag([card(0, "Lens")]), self.load.call_count), ([], [], 1))
        with mock.patch.object(tagger, "RETRY_AFTER", 0):
            self.load.side_effect = lambda: stand_in
            self.assertEqual(len(self.tag([card(0, "Lens")])), 1)

    def test_a_slow_first_download_does_not_hold_the_request_and_is_kept(self):
        self.load.side_effect = lambda: time.sleep(0.4) or stand_in
        with mock.patch.dict(os.environ, {"LOCAL_TAGGER_SECONDS": "0.05"}):
            self.assertEqual(self.tag([card(0, "Lens")]), [])
        self.assertEqual(len(self.tag([card(0, "Lens")])), 1)
        self.assertEqual(self.load.call_count, 1)

    def test_it_stands_aside_when_off_or_without_topic_lines(self):
        self.assertEqual(self.tag([card(0, "Lens")], [{**u, "topics": []} for u in UNITS]), [])
        with mock.patch.dict(os.environ, {"LOCAL_TAGGER": "off"}):
            self.assertEqual(self.tag([card(0, "Lens")]), [])
        self.assertEqual(self.load.call_count, 0)


if __name__ == "__main__":
    unittest.main()
