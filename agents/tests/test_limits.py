"""The limits on reading a file: pixels, memory, time, pages per model call, and what is left behind. Ordinary files are used with the limits turned down."""
import json, os, subprocess, sys, tempfile, unittest, zlib
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
import extract, fixtures
from unittest import mock
from fastapi import HTTPException
from test_cascade import SCAN, TEXT, ocr_ready, read
from test_service import PROD, SETUP, run


def one_page(content: bytes, resources: bytes = b"", more: dict | None = None) -> bytes:
    """A PDF of one page made by hand. Content and streams are given ready packed (FlateDecode)."""
    stream = lambda head, data: b"<< " + head + b" /Filter /FlateDecode /Length %d >>\nstream\n" % len(data) + data + b"\nendstream"
    objects = {1: b"<< /Type /Catalog /Pages 2 0 R >>", 2: b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>", 4: stream(b"", content),
               3: b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << " + resources + b" >> >>",
               **{n: stream(*parts) for n, parts in (more or {}).items()}}
    out, at = b"%PDF-1.7\n", []
    for n in sorted(objects):
        at.append(len(out))
        out += b"%d 0 obj\n" % n + objects[n] + b"\nendobj\n"
    return out + b"xref\n0 %d\n0000000000 65535 f \n" % (len(at) + 1) + b"".join(b"%010d 00000 n \n" % a for a in at) + \
        b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(at) + 1, len(out))


def peak_mb(path: str, language: str = "English", **env) -> float:
    """The most memory the reading process took, whether or not it was ended for it."""
    code = ("import resource, subprocess, sys\n"
            f"subprocess.run([sys.executable, 'extract.py', 'pages', 'pdf', {path!r}, '-', '1', '', {language!r}, '0'], stdout=subprocess.DEVNULL)\n"
            "print(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / (1 << 20 if sys.platform == 'darwin' else 1 << 10))")
    out = subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(extract.__file__), env={**os.environ, **env}, capture_output=True, text=True, timeout=120)
    return float(out.stdout.strip().splitlines()[-1])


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

    def test_a_picture_inside_nested_drawings_is_counted(self):
        form = lambda inner: (b"/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Resources << /XObject << /N %d 0 R >> >>" % inner, zlib.compress(b"q 595 0 0 842 0 0 cm /N Do Q" if inner == 8 else b"/N Do"))
        picture = (b"/Type /XObject /Subtype /Image /Width 2000 /Height 2000 /BitsPerComponent 1 /ColorSpace /DeviceGray", zlib.compress(bytes(250 * 2000)))
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "nested.pdf")
            with open(path, "wb") as f:
                f.write(one_page(zlib.compress(b"/N Do"), b"/XObject << /N 5 0 R >>", {5: form(6), 6: form(7), 7: form(8), 8: picture}))
            r = read(path, MAX_MEGAPIXELS="1")
        self.assertEqual(r["routes"], {"failed": 1}); self.assertIn("4 megapixels", r["pages"][0]["why"])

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
                self.assertLess(peak_mb(SCAN, language, EXTRACT_MEMORY_MB="4096"), 1000)

    def test_a_page_that_unpacks_to_two_gigabytes_is_stopped_near_the_limit(self):
        pack = zlib.compressobj(9)
        content = b"".join(pack.compress(b" " * (1 << 20)) for _ in range(2048)) + pack.flush()
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "swells.pdf")
            with open(path, "wb") as f:
                f.write(one_page(content))
            self.assertLess(peak_mb(path, EXTRACT_MEMORY_MB="1024"), 1024 * 1.2)
            r = subprocess.run([sys.executable, "extract.py", "pages", "pdf", path, "-", "1", "", "English", "0"], cwd=os.path.dirname(extract.__file__),
                               env={**os.environ, "EXTRACT_MEMORY_MB": "1024"}, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 137, r.stderr[-300:]); self.assertRegex(r.stderr, r"memory guard: \d+ MB used, limit 1024 MB")

    def test_on_linux_the_memory_is_what_the_reader_holds_now(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "status")
            with open(path, "w") as f:
                f.write("Name:\tpython\nVmPeak:\t 9000000 kB\nVmHWM:\t 1600000 kB\nVmRSS:\t   51200 kB\nRssAnon:\t   40000 kB\n")
            with mock.patch.object(sys, "platform", "linux"):
                self.assertEqual(extract.memory_used(path), 50 << 20)
                with open(path, "w") as f:
                    f.write("Name:\tpython\n")
                for unusable in (path, os.path.join(d, "missing")):       # then the peak is used, so that the reader is never without a limit
                    self.assertGreater(extract.memory_used(unusable), 1 << 20)
            with mock.patch.object(sys, "platform", "darwin"):
                self.assertGreater(extract.memory_used(path), 1 << 20, "macOS has no /proc and reports the peak in bytes")

    @unittest.skipUnless(sys.platform == "linux", "only Linux counts the peak of the process that started the reader")
    def test_the_memory_of_the_process_that_starts_the_reader_is_not_counted(self):
        code = ("import resource, subprocess, sys\n"
                "held = b'x' * (1300 << 20)\ndel held\n"
                "assert resource.getrusage(resource.RUSAGE_SELF).ru_maxrss > 1300 << 10\n"
                f"sys.exit(subprocess.run([sys.executable, 'extract.py', 'pages', 'pdf', {TEXT!r}, '-', '1', '', 'English', '0']).returncode)")
        r = subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(extract.__file__), env={**os.environ, "EXTRACT_MEMORY_MB": "1024"}, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr[-300:])
        said = [json.loads(line) for line in r.stdout.splitlines() if line.startswith("{")]
        self.assertEqual(sum("result" in m for m in said), 6); self.assertTrue(said[-1].get("done"))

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

    @unittest.skipUnless(ocr_ready(), "local OCR models could not be loaded")
    def test_the_ocr_library_reports_nothing_and_leaves_no_file(self):
        with tempfile.TemporaryDirectory() as d:       # its telemetry, on by default, keeps a session file in the temporary folder
            env = {k: v for k, v in os.environ.items() if k != "ORT_DISABLE_TELEMETRY"}
            subprocess.run([sys.executable, "extract.py", "pages", "pdf", SCAN, "-", "1", "1", "English", "0"], cwd=os.path.dirname(extract.__file__), env={**env, "TMPDIR": d}, capture_output=True, timeout=120, check=True)
            self.assertEqual(os.listdir(d), [])
            self.assertEqual(run({**env, **PROD, "TMPDIR": d, "ORT_DISABLE_TELEMETRY": "0"}, SETUP + "import os, onnxruntime\nprint(json.dumps(os.environ['ORT_DISABLE_TELEMETRY']))"), "1")
            self.assertEqual(os.listdir(d), [])


if __name__ == "__main__":
    unittest.main()
