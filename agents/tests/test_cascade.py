"""The per-page reading cascade and its supervisor, on code-made fixtures (tests/fixtures/make_reading.py made the PDFs and picture).

These prove routing, isolation of bad pages, limits and flat memory. They do not prove that every real file is read correctly:
the fixtures are clean, printed pages, and no real scan, handwriting or poor photograph is among them.
Local OCR needs its models (about 57 MB, fetched once on first use); the OCR tests are skipped when they cannot be loaded.
"""
import asyncio, contextlib, io, json, os, subprocess, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import no_telemetry  # before anything that loads CrewAI
import cascade, extract, retry, service

HERE = os.path.join(os.path.dirname(__file__), "fixtures")
TEXT, SCAN, PICTURE = (os.path.join(HERE, f) for f in ("text.pdf", "scan2.pdf", "en.png"))


def ocr_ready() -> bool:
    try:
        cascade.ocr_engine("latin"); return True
    except Exception:
        return False


def read(path, ext="pdf", language="English", every=False, only=None, **env):
    with mock.patch.dict(os.environ, {"FOCUSFLOW_TEST": "1", **env}):
        return asyncio.run(service.read_file_pages(ext, path, retry.Job(), language, every, only))


class Routes(unittest.TestCase):
    def test_text_pages_with_headings_tables_columns_or_formulas_go_to_the_layout_engine(self):
        r = read(TEXT)
        self.assertEqual([p["route"] for p in r["pages"]], ["layout"] * 6)
        self.assertEqual(r["routes"], {"layout": 6}); self.assertEqual(r["failed"], 0)
        self.assertIn("Thermodynamics", r["pages"][0]["headings"][0]["title"]); self.assertEqual(r["pages"][0]["headings"][0]["level"], 1)
        self.assertIn("| Isothermal | Q = W |", r["pages"][1]["text"])

    def test_light_keeps_the_text_layer(self):
        self.assertEqual(read(TEXT, DOC_ENGINE="light")["routes"], {"local": 6})

    def test_every_page_to_the_model_when_asked(self):
        r = read(TEXT, every=True)
        self.assertEqual(r["routes"], {"weak": 6}); self.assertIn("as asked", r["pages"][0]["why"])

    @unittest.skipUnless(ocr_ready(), "local OCR models could not be loaded")
    def test_scanned_pages_go_to_local_ocr_and_unreadable_script_to_the_model(self):
        r = read(SCAN, language="English")
        self.assertEqual([p["route"] for p in r["pages"]], ["ocr", "weak"])  # an English page, then a Telugu one the Latin reader cannot trust
        self.assertIn("Thermodynamics", r["pages"][0]["text"]); self.assertGreaterEqual(r["pages"][0]["confidence"], 0.8)
        self.assertEqual([p["route"] for p in read(SCAN, language="Telugu")["pages"]], ["ocr", "ocr"])
        self.assertEqual([p["route"] for p in read(SCAN, language="Hindi")["pages"]], ["ocr", "weak"])

    @unittest.skipUnless(ocr_ready(), "local OCR models could not be loaded")
    def test_a_picture_upload_is_read_locally(self):
        r = read(PICTURE, ext="png")
        self.assertEqual(r["pages"][0]["route"], "ocr"); self.assertIn("isolated system", r["pages"][0]["text"])

    def test_confidence_falls_with_junk_pictures_and_maths(self):
        clean = {"chars": 800, "junk": 0, "pictures": 0, "maths": 0}
        self.assertEqual(cascade.text_confidence(clean), 1.0)
        self.assertLess(cascade.text_confidence({**clean, "junk": 0.1}), 0.6)
        self.assertLess(cascade.text_confidence({**clean, "chars": 60, "pictures": 0.9}), 0.35)
        self.assertLess(cascade.text_confidence({**clean, "maths": 0.08}), 0.7)


class OnePageAtATime(unittest.TestCase):
    """The layout engine works through every page of the file it is given, whatever pages are asked for: a long article cost 35 seconds a page."""
    def test_the_layout_engine_is_given_only_the_page_being_read(self):
        import edgeparse, pypdfium2
        given, real = [], edgeparse.convert

        def convert(path, **kw):
            pdf = pypdfium2.PdfDocument(path); given.append(len(pdf)); pdf.close()
            return real(path, **kw)

        with mock.patch.object(edgeparse, "convert", convert), mock.patch.dict(os.environ, {"DOC_ENGINE": "deep"}):
            pages = extract.read("pdf", TEXT)["pages"]
        self.assertEqual(given, [1] * 6)
        self.assertEqual([p["route"] for p in pages], ["layout"] * 6)
        self.assertIn("| Isothermal | Q = W |", pages[1]["text"], "the second page is given as itself, not as the first")

    def test_the_reader_keeps_its_temporary_files_where_the_supervisor_removes_them(self):
        folders, real = [], asyncio.create_subprocess_exec      # a reader that is ended cannot remove its own files

        async def start(*args, **kw):
            folders.append((kw["env"]["TMPDIR"], os.path.isdir(kw["env"]["TMPDIR"])))
            return await real(*args, **kw)

        with mock.patch.object(asyncio, "create_subprocess_exec", start):
            r = read(TEXT, EXTRACT_FAULT="crash:4")
        self.assertEqual(r["routes"], {"layout": 5, "failed": 1})
        self.assertEqual([there for _, there in folders], [True, True]); self.assertFalse(any(os.path.exists(f) for f, _ in folders))


class Isolation(unittest.TestCase):
    def test_a_hanging_page_and_a_crashing_page_are_skipped_with_reasons(self):
        r = read(TEXT, DOC_ENGINE="light", EXTRACT_FAULT="hang:2,crash:4", PAGE_SECONDS="3")
        self.assertEqual([p["route"] for p in r["pages"]], ["local", "failed", "local", "failed", "local", "local"])
        self.assertIn("longer than 3 seconds", r["pages"][1]["why"]); self.assertIn("stopped the reader", r["pages"][3]["why"])
        self.assertEqual(r["failed"], 2); self.assertEqual(r["routes"], {"local": 4, "failed": 2})

    def ended(self, code: str, **env):
        """A read whose reader is replaced by `code`, which ends page 1 its own way; the reader started after it finishes page 2. Gives the result and the log."""
        real, log = asyncio.create_subprocess_exec, io.StringIO()
        body = ("import json, os, signal, sys\nsay = lambda m: print(json.dumps(m), flush=True)\n"
                "if sys.argv[5] == '1':\n    say({'start': 1, 'of': 2})\n" + "".join("    " + l + "\n" for l in code.splitlines()) +
                "say({'page': 2, 'of': 2, 'result': {'n': 2, 'text': 'two', 'route': 'local'}}); say({'done': True, 'unit': 'page', 'of': 2})")
        with mock.patch.object(asyncio, "create_subprocess_exec", lambda exe, script, *a, **kw: real(exe, "-c", body, *a, **kw)), contextlib.redirect_stderr(log):
            return read(TEXT, **env), log.getvalue()

    def test_how_a_reader_ended_is_in_the_log_and_the_reason(self):
        r, log = self.ended("sys.stderr.write('first\\nImportError: libGL.so.1: cannot open shared object file ' + 'x' * 500 + '\\n'); sys.stderr.flush()\nos.kill(os.getpid(), signal.SIGSEGV)")
        why = r["pages"][0]["why"]
        self.assertEqual(r["routes"], {"failed": 1, "local": 1})
        for said in (why, log):
            self.assertIn("exit -11, signal SIGSEGV", said); self.assertIn("ImportError: libGL.so.1: cannot open shared object file", said); self.assertNotIn("first", said)
        self.assertTrue(why.startswith("stopped the reader [reader: "), why); self.assertLessEqual(len(why.split("last line: ")[1]), 201)

    def test_no_word_of_the_file_reaches_the_log_or_the_reason(self):
        for line, kept in (("ValueError: invalid literal for int(): 'Entropy never decreases'", "ValueError"), ("Entropy never decreases", "not shown"),
                           ("pdf.errors.PageError: Entropy never decreases", "pdf.errors.PageError")):
            r, log = self.ended(f"sys.stderr.write({line!r}); sys.stderr.flush(); os._exit(1)")
            for said in (r["pages"][0]["why"], log):
                self.assertIn(kept, said); self.assertNotIn("Entropy", said)

    def test_a_reader_that_writes_much_to_stderr_is_not_held_up(self):
        r, _ = self.ended("sys.stderr.write('x' * (1 << 21)); sys.stderr.flush()\nsay({'page': 1, 'of': 2, 'result': {'n': 1, 'text': 'one', 'route': 'local'}})", PAGE_SECONDS="10")
        self.assertEqual(r["routes"], {"local": 2})

    def test_a_reader_ended_before_its_first_page_is_explained_in_the_log_only(self):
        split = lambda: asyncio.run(service.child(["split", "pdf", TEXT, os.devnull, "1"]))
        for call, told in ((lambda: read(TEXT, EXTRACT_MEMORY_MB="1"), "That file could not be read. Save it again and upload it."),
                           (split, "That file needs too much memory to read, or could not be read. Split it, then upload the parts.")):
            log = io.StringIO()
            with mock.patch.dict(os.environ, {"EXTRACT_MEMORY_MB": "1"}), contextlib.redirect_stderr(log), self.assertRaises(service.HTTPException) as e:
                call()
            self.assertEqual((e.exception.status_code, e.exception.detail), (422, told))
            self.assertRegex(log.getvalue(), r"exit 137, no signal; last line: memory guard: \d+ MB used, limit 1 MB, \d+\.\d\d s after the start")

    def test_the_upload_time_limit_marks_the_pages_not_reached(self):
        r = read(TEXT, DOC_ENGINE="light", EXTRACT_FAULT="hang:3", PAGE_SECONDS="30", EXTRACT_SECONDS="3")
        self.assertEqual([p["route"] for p in r["pages"]][:2], ["local", "local"])
        self.assertTrue(all(p["route"] == "failed" and "3-second limit for one upload" in p["why"] for p in r["pages"][2:]), r["pages"][2:])

    def test_a_retry_reads_only_the_pages_asked_for(self):
        r = read(TEXT, DOC_ENGINE="light", only=[2, 4])
        self.assertEqual([p["n"] for p in r["pages"]], [2, 4]); self.assertEqual(r["routes"], {"local": 2})


class Memory(unittest.TestCase):
    def peak(self, pages: int, folder: str) -> float:
        """Peak memory, in MB, of the reading process for a generated PDF of this many pages."""
        import pypdfium2 as pdfium
        path = os.path.join(folder, f"{pages}.pdf")
        doc, src = pdfium.PdfDocument.new(), pdfium.PdfDocument(TEXT)
        for start in range(0, pages, 6):
            doc.import_pages(src, list(range(min(6, pages - start))))
        doc.save(path)
        code = ("import asyncio, resource, sys, json, service, retry\n"
                f"r = asyncio.run(service.read_file_pages('pdf', {path!r}, retry.Job()))\n"
                "print(json.dumps({'n': len(r['pages']), 'failed': r['failed'], 'mb': resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / (1 << 20 if sys.platform == 'darwin' else 1 << 10)}))")
        env = {**os.environ, "DOC_ENGINE": "light", "MAX_PAGES": "2000", "EXTRACT_SECONDS": "600"}
        out = json.loads(subprocess.run([sys.executable, "-c", code], cwd=os.path.dirname(os.path.dirname(__file__)), env=env, capture_output=True, text=True, timeout=900).stdout.strip().splitlines()[-1])
        self.assertEqual((out["n"], out["failed"]), (pages, 0))
        return out["mb"]

    def test_peak_memory_does_not_grow_with_pages(self):
        with tempfile.TemporaryDirectory() as folder:
            small, large = self.peak(100, folder), self.peak(1000, folder)
        print(f"peak memory of the reader: 100 pages {small:.0f} MB, 1,000 pages {large:.0f} MB", file=sys.stderr)
        self.assertLess(large, small * 1.25 + 10)


class Slides(unittest.TestCase):
    @unittest.skipUnless(ocr_ready(), "local OCR models could not be loaded")
    def test_notes_tables_and_a_picture_only_slide(self):
        from pptx import Presentation
        from pptx.util import Inches
        deck = Presentation()
        s1 = deck.slides.add_slide(deck.slide_layouts[1]); s1.shapes.title.text = "Entropy"; s1.placeholders[1].text = "Entropy never decreases in an isolated system."
        s1.notes_slide.notes_text_frame.text = "Mention the Clausius inequality here."
        s2 = deck.slides.add_slide(deck.slide_layouts[5]); s2.shapes.title.text = "Processes"
        t = s2.shapes.add_table(2, 2, Inches(1), Inches(2), Inches(6), Inches(1)).table
        for (r, c), v in {(0, 0): "Process", (0, 1): "Work", (1, 0): "Isochoric", (1, 1): "0"}.items():
            t.cell(r, c).text = v
        s3 = deck.slides.add_slide(deck.slide_layouts[6]); s3.shapes.add_picture(PICTURE, Inches(0.2), Inches(2), width=Inches(9.5))
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "deck.pptx"); deck.save(path)
            r = read(path, ext="pptx")
        self.assertEqual(r["unit"], "slide"); pages = r["pages"]
        self.assertIn("Clausius inequality", pages[0]["text"])
        self.assertIn("Isochoric", pages[1]["text"]); self.assertIn("Process", pages[1]["text"])
        self.assertEqual(pages[2]["route"], "ocr"); self.assertIn("isolated system", pages[2]["text"])


if __name__ == "__main__":
    unittest.main()


class Spreadsheets(unittest.TestCase):
    def book(self, folder, sheets=2, rows=3, cols=3, name="book.xlsx", macro=False):
        from openpyxl import Workbook
        wb = Workbook(); wb.remove(wb.active)
        for s in range(sheets):
            ws = wb.create_sheet(f"Unit {s + 1}")
            ws.append([f"Head {c}" for c in range(cols)])
            for r in range(rows - 1):
                ws.append([r * c for c in range(cols)])
        ws["A2"] = "=1+1"                           # a formula: only its stored value is read, and here none is stored
        path = os.path.join(folder, name); wb.save(path)
        if macro:
            import zipfile
            with zipfile.ZipFile(path, "a") as z:
                z.writestr("xl/vbaProject.bin", b"macro")
        return path

    def test_one_sheet_per_unit_as_a_table(self):
        with tempfile.TemporaryDirectory() as f:
            r = read(self.book(f), ext="xlsx")
        self.assertEqual((r["unit"], len(r["pages"])), ("sheet", 2))
        self.assertTrue(r["pages"][0]["text"].startswith("## Unit 1\n\n| Head 0 | Head 1 | Head 2 |\n| --- | --- | --- |"))
        self.assertNotIn("=1+1", r["pages"][1]["text"])

    def test_limits_of_20_sheets_2000_rows_and_50_columns(self):
        with tempfile.TemporaryDirectory() as f:
            r = read(self.book(f, sheets=21, rows=2005, cols=55), ext="xlsx")
        self.assertEqual(len(r["pages"]), 20)
        body = r["pages"][0]["text"].splitlines()
        self.assertEqual(len(body) - 2, 2001)                 # the heading line and its blank, then 2,000 rows and the rule under the first
        self.assertEqual(body[2].count("|") - 1, 50)

    def test_a_workbook_with_macros_is_refused(self):
        with tempfile.TemporaryDirectory() as f:
            with self.assertRaises(Exception) as e:
                read(self.book(f, macro=True), ext="xlsx")
        self.assertIn("macros", str(getattr(e.exception, "detail", e.exception)))

    def test_a_zip_bomb_workbook_is_refused_like_other_office_files(self):
        with tempfile.TemporaryDirectory() as f:
            with self.assertRaises(Exception) as e:
                read(self.book(f, sheets=3, rows=2000, cols=50), ext="xlsx", MAX_UNZIPPED_MB="1")
        self.assertIn("expands to more than", str(getattr(e.exception, "detail", e.exception)))

    def test_csv_is_one_sheet(self):
        with tempfile.TemporaryDirectory() as f:
            path = os.path.join(f, "marks.csv")
            with open(path, "w", encoding="utf-8") as out:
                out.write("Topic,Marks\nOptics,12\nWaves,8\n")
            r = read(path, ext="csv")
        self.assertEqual(r["unit"], "sheet"); self.assertIn("| Optics | 12 |", r["pages"][0]["text"])
