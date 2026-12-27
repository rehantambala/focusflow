"""The limits on reading a file: pixels, memory, time, pages per model call, and what is left behind. Ordinary files are used with the limits turned down."""
import json, os, subprocess, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
import extract, fixtures
from fastapi import HTTPException
from test_cascade import SCAN, TEXT, ocr_ready, read
from test_service import PROD, SETUP, run


class Pixels(unittest.TestCase):
    def test_a_picture_over_the_limit_is_refused_before_it_is_decoded(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "page.png")
            fixtures.picture(["Entropy never decreases."]).save(path)       # 1240 by 1754 pixels
            with self.assertRaises(HTTPException) as e:
                read(path, ext="png", MAX_MEGAPIXELS="1")
        self.assertIn("more than 1 megapixels", str(e.exception.detail))

    def test_a_scanned_page_whose_picture_is_over_the_limit_fails_with_the_reason(self):
        r = read(SCAN, MAX_MEGAPIXELS="1")
        self.assertEqual(r["routes"], {"failed": 2}, "it is neither decoded here nor sent to the model")
        self.assertIn("megapixels", r["pages"][0]["why"])

    def test_text_beside_a_large_picture_is_still_read(self):
        self.assertEqual(read(TEXT, DOC_ENGINE="light", MAX_MEGAPIXELS="1")["routes"], {"local": 6})

    def test_the_drawing_of_a_page_has_a_largest_size(self):
        import cascade
        for wide, high in ((595, 842), (14400, 14400), (200000, 100), (1, 1)):
            scale = cascade.drawing_scale(wide, high)
            self.assertLessEqual(max(wide, high) * scale, cascade.LONGEST + 1)
        self.assertEqual(cascade.drawing_scale(595, 842), 2, "an A4 page is drawn as before")


class Memory(unittest.TestCase):
    @unittest.skipUnless(ocr_ready(), "local OCR models could not be loaded")
    def test_reading_a_scan_stays_under_one_gigabyte(self):
        for language in ("English", "Telugu"):
            with self.subTest(language):
                self.assertLess(self.peak(language), 1000)

    def peak(self, language: str) -> float:
        code = ("import os, resource, subprocess, sys\n"
                f"subprocess.run([sys.executable, 'extract.py', 'pages', 'pdf', {SCAN!r}, '-', '1', '', {language!r}, '0'], stdout=subprocess.DEVNULL, check=True)\n"
                "print(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / (1 << 20 if sys.platform == 'darwin' else 1 << 10))")
        out = subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(extract.__file__), env={**os.environ, "EXTRACT_MEMORY_MB": "4096"}, capture_output=True, text=True, timeout=120)
        return float(out.stdout.strip().splitlines()[-1])

    def test_the_reader_is_ended_at_one_gigabyte_unless_told_otherwise(self):
        self.assertEqual(extract.memory_mb(), 1024)


class ModelPages(unittest.TestCase):
    def test_at_most_fifteen_pages_go_in_one_call(self):
        ask = lambda n: f'c.post("/read-pages?ext=pdf&pages={",".join(map(str, range(1, n + 1)))}", content=b"no pdf", headers={{"x-agents-token": "test-agents-token-12345"}}).json()["detail"]'
        fifteen, sixteen = run(PROD, SETUP + f"print(json.dumps([{ask(15)}, {ask(16)}]))")
        self.assertNotIn("between 1 and 15", fifteen); self.assertIn("between 1 and 15", sixteen)


class LeftBehind(unittest.TestCase):
    def test_a_reader_that_hangs_is_ended_and_its_files_are_removed(self):
        with tempfile.TemporaryDirectory() as d:
            env = {**PROD, "TMPDIR": d, "FOCUSFLOW_TEST": "1", "EXTRACT_FAULT": "hang:2", "PAGE_SECONDS": "2", "DOC_ENGINE": "light"}
            code, routes = run(env, SETUP + f"""
r = c.post("/extract?ext=pdf", content=open({TEXT!r}, "rb").read(), headers={{"x-agents-token": "test-agents-token-12345"}})
print(json.dumps([r.status_code, r.json()["routes"]]))""")
            self.assertEqual([code, routes], [200, {"local": 5, "failed": 1}])
            self.assertEqual(os.listdir(d), [])
            self.assertNotIn(d, subprocess.run(["ps", "-axo", "command"], capture_output=True, text=True).stdout)


if __name__ == "__main__":
    unittest.main()
