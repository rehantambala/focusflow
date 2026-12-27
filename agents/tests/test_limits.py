"""The limits on reading a file: pixels, memory, time, pages per model call, and what is left behind. Ordinary files are used with the limits turned down."""
import json, os, subprocess, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
import extract
from test_cascade import SCAN, TEXT, ocr_ready
from test_service import PROD, SETUP, run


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
