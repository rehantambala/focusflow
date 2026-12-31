"""Edge cases, one named test each. Files are made by code; the model is a stand-in."""
import io, os, sys, tempfile, unittest, zipfile
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
from unittest import mock
import extract, fixtures, retry, safety
from test_extract import LINE, read
from test_service import PROD, SETUP, run

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'


def mcq(**kw):
    return {"topic": "T", "q": "Q", "options": ["a", "b", "c", "d"], "answer": 0, "explanation": "e", **kw}


def docx_with(body: str) -> bytes:
    base = zipfile.ZipFile(io.BytesIO(fixtures.docx([("", "x")])))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for item in base.namelist():
            z.writestr(item, f'<?xml version="1.0"?><w:document {W}><w:body>{body}</w:body></w:document>' if item == "word/document.xml" else base.read(item))
    return out.getvalue()


def para(text: str) -> str:
    return f"<w:p><w:r><w:t>{text}</w:t></w:r></w:p>"


class Upload(unittest.TestCase):
    def refused(self, ext, data, words):
        with self.assertRaises(extract.Refused) as e:
            read(ext, data)
        self.assertIn(words, str(e.exception))

    def test_a_photograph_rotated_by_exif_is_turned_upright(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "a.jpg"), os.path.join(d, "b.jpg")
            exif = Image.Exif()
            exif[0x0112] = 6                      # taken with the phone held upright
            Image.new("RGB", (400, 200), "white").save(src, exif=exif)
            extract.upright(src, "jpg", out)
            turned = Image.open(out)
            self.assertEqual(turned.size, (200, 400))
            self.assertNotIn(0x0112, turned.getexif())

    def test_a_picture_goes_to_the_model_when_every_page_is_asked_for_and_a_dark_or_blank_one_is_named(self):
        from PIL import Image, ImageDraw
        ink = Image.new("RGB", (900, 600), "white")
        ImageDraw.Draw(ink).line([(50, 50), (800, 500)], fill="black", width=20)
        found = {}
        with tempfile.TemporaryDirectory() as d:
            for name, image in (("ink", ink), ("dark", ink.point(lambda v: v // 8)), ("blank", Image.new("RGB", (900, 600), "white"))):
                path = os.path.join(d, name + ".png")
                image.save(path)
                with mock.patch("cascade.ocr_picture", return_value={"text": "iNF", "confidence": .97}):
                    [found[name]] = extract.read("png", path, every=True)["pages"]
                    [plain] = extract.read("png", path)["pages"]
                self.assertEqual((plain["route"], "held" in plain, "look" in plain), ("ocr", False, False))
        self.assertEqual([(p["route"], p["held"], p.get("look")) for p in found.values()], [("weak", "ocr", None), ("weak", "ocr", "dark"), ("weak", "ocr", "blank")])

    def test_one_page_is_drawn_as_a_jpeg_and_a_page_that_is_not_there_is_refused(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "a.pdf"), os.path.join(d, "b.jpg")
            with open(src, "wb") as f:
                f.write(fixtures.image_pdf([["one"], ["two"]]))
            extract.picture(src, "pdf", out, 2)
            drawn = Image.open(out)
            self.assertEqual((drawn.format, max(drawn.size) <= extract.SHOWN), ("JPEG", True))
            with self.assertRaises(extract.Refused):
                extract.picture(src, "pdf", out, 3)

    def test_a_password_protected_pdf_says_so(self):
        data = fixtures.text_pdf([LINE]).replace(b"/Root 1 0 R", b"/Root 1 0 R /ID [<00><00>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <" + b"11" * 32 + b"> /U <" + b"22" * 32 + b"> >>")
        self.refused("pdf", data, "protected by a password")

    def test_a_corrupt_pdf_is_refused(self):
        self.refused("pdf", b"%PDF-1.7\n" + os.urandom(400), "could not be opened")

    def test_a_truncated_pdf_is_refused_or_read_without_inventing_text(self):
        whole = fixtures.text_pdf([LINE * 4] * 3)
        try:
            pages = read("pdf", whole[: len(whole) // 3])["pages"]
        except extract.Refused:
            return
        self.assertTrue(all("Entropy" in p["text"] or p["route"] == "weak" for p in pages))

    def test_a_pdf_with_no_pages_is_refused(self):
        import json, subprocess      # a fresh process, as in production: PDFium's last error is otherwise carried over
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "a.pdf"), os.path.join(d, "o.json")
            with open(src, "wb") as f:
                f.write(fixtures.text_pdf([]))
            subprocess.run([sys.executable, extract.__file__, "read", "pdf", src, out], check=True, capture_output=True)
            with open(out, encoding="utf-8") as f:
                self.assertIn("no pages", json.load(f)["error"])

    def test_a_wrong_extension_is_refused(self):
        self.refused("docx", fixtures.text_pdf([LINE]), "not really a .docx file")
        self.refused("docx", fixtures.pptx(["a: b"]), "not really a .docx file")

    def test_a_huge_page_size_does_not_stop_the_reading(self):
        data = fixtures.text_pdf([LINE * 4]).replace(b"/MediaBox [0 0 595 842]", b"/MediaBox [0 0 90000000 90000000]")
        self.assertEqual(len(read("pdf", data)["pages"]), 1)

    def test_a_huge_picture_is_refused_before_it_is_decoded(self):
        from PIL import Image
        out = io.BytesIO()
        Image.new("1", (10_000, 7_000)).save(out, "PNG")
        self.refused("png", out.getvalue(), "megapixels")

    def test_two_columns_are_read_one_after_the_other(self):
        body = b"BT /F1 10 Tf 40 800 Td 12 TL (left one) ' (left two) ' ET BT /F1 10 Tf 320 800 Td 12 TL (right one) ' (right two) ' ET"
        data = fixtures.text_pdf(["x"])
        start, end = data.index(b"stream\n") + 7, data.index(b"\nendstream")
        data = data[:start] + body + data[end:]
        text = read("pdf", data)["pages"][0]["text"]
        self.assertLess(text.index("left two"), text.index("right one"))

    def test_a_docx_keeps_tables_and_accepted_changes_and_leaves_out_deletions_and_comments(self):
        cell = lambda t: f"<w:tc>{para(t)}</w:tc>"
        body = (f"<w:tbl><w:tr>{cell('Quantity')}{cell('Unit')}</w:tr><w:tr>{cell('Force')}{cell('newton')}</w:tr></w:tbl>"
                "<w:p><w:ins w:id=\"1\" w:author=\"a\"><w:r><w:t>inserted words</w:t></w:r></w:ins><w:del w:id=\"2\" w:author=\"a\"><w:r><w:delText>struck words</w:delText></w:r></w:del>"
                "<w:commentRangeStart w:id=\"0\"/><w:r><w:t> kept</w:t></w:r><w:commentRangeEnd w:id=\"0\"/><w:r><w:commentReference w:id=\"0\"/></w:r></w:p>")
        text = " ".join(p["text"] for p in read("docx", docx_with(body))["pages"])
        for words in ("Quantity", "newton", "inserted words", "kept"):
            self.assertIn(words, text)
        self.assertNotIn("struck words", text)

    def test_pptx_hidden_image_only_and_notes_only_slides_keep_their_numbers(self):
        from PIL import Image
        from pptx import Presentation
        deck, out, picture = Presentation(), io.BytesIO(), io.BytesIO()
        Image.new("RGB", (20, 20), "black").save(picture, "PNG")
        hidden = deck.slides.add_slide(deck.slide_layouts[5])
        hidden.shapes.title.text = "Hidden slide words"
        hidden._element.set("show", "0")
        deck.slides.add_slide(deck.slide_layouts[6]).shapes.add_picture(io.BytesIO(picture.getvalue()), 0, 0)
        deck.slides.add_slide(deck.slide_layouts[6]).notes_slide.notes_text_frame.text = "Only in the speaker notes"
        deck.save(out)
        pages = read("pptx", out.getvalue())["pages"]
        self.assertEqual([p["n"] for p in pages], [1, 2, 3])
        self.assertIn("Hidden slide words", pages[0]["text"])      # read: a hidden slide is still the lecturer's material
        self.assertEqual(pages[1]["text"], "")
        self.assertIn("Only in the speaker notes", pages[2]["text"])

    def test_a_partial_upload_leaves_no_file_behind(self):
        r = run(PROD, SETUP + """
import tempfile, os
own = tempfile.TemporaryDirectory(); tempfile.tempdir = own.name  # a folder of its own: other programs write to the shared one
r = c.post("/extract?ext=pdf", content=b"%PDF-1.4 and then the connection ended", headers={"x-agents-token": "test-agents-token-12345"})
print(json.dumps([r.status_code, len(os.listdir(own.name))]))
""")
        self.assertEqual(r, [422, 0])


class Agents(unittest.TestCase):
    def test_broken_json_is_repaired_once(self):
        self.assertEqual(safety.repaired_json('```json\n{"a": [1, 2,], }\n```'), {"a": [1, 2]})
        self.assertEqual(safety.repaired_json('{"cards": [{"q": "x {y}"}, {"q": "cut off'), {"cards": [{"q": "x {y}"}]})

    def test_json_that_cannot_be_repaired_fails(self):
        for bad in ("no json here", "{{{", '{"a": nonsense}'):
            with self.assertRaises(ValueError):
                safety.repaired_json(bad)

    def test_a_spent_daily_allowance_gives_a_plain_message(self):
        r = run(PROD, SETUP + """
def boom(m, job=None):
    job.limit, job.spent = "gemini-day", ["one", "two"]
    raise service.retry.DailyQuota(job.spent)
service.crew_run = boom
r = c.post("/summarise", json={"text": "x" * 300}, headers={"x-agents-token": "test-agents-token-12345"})
print(json.dumps([r.status_code, r.json()["detail"]]))
""")
        self.assertEqual(r[0], 429)
        self.assertIn("daily allowance is used up", r[1])
        self.assertIn("still work", r[1])

    def test_answer_keys_are_not_all_in_one_position(self):
        out = safety.clean_material({"cards": [], "mcqs": [mcq(q=f"Q{i}") for i in range(6)], "summary": "s"})["mcqs"]
        self.assertGreater(len({q["answer"] for q in out}), 1)
        self.assertTrue(all(q["options"][q["answer"]] == "a" for q in out))

    def test_duplicate_options_are_rejected(self):
        out = safety.clean_material({"cards": [{"topic": "T", "q": "Q", "a": "A"}], "mcqs": [mcq(options=["a", "A ", "c", "d"])]})
        self.assertEqual(out["mcqs"], [])

    def test_no_correct_option_or_several_are_rejected(self):
        bad = [mcq(answer=None), mcq(answer=-1), mcq(answer=4), mcq(answer=[0, 1]), mcq(answer=True)]
        self.assertEqual(safety.clean_material({"cards": [{"topic": "T", "q": "Q", "a": "A"}], "mcqs": bad})["mcqs"], [])

    def test_the_configured_model_name_is_checked_at_start_up(self):
        r = run(PROD, SETUP + """
import gemini
gemini.KEY = lambda: "stand-in"
gemini.EXPRESS = lambda: False
gemini.requests.get = lambda *a, **k: type("R", (), {"status_code": 404, "text": ""})()
asyncio.run(service.check_model())
print(json.dumps(c.get("/health", headers={"x-agents-token": "test-agents-token-12345"}).json()["modelFound"]))
""")
        self.assertIs(r, False)

    def test_a_missing_key_stops_production_with_the_name_only(self):
        p = run({**PROD, "GEMINI_API_KEY": "", "GOOGLE_API_KEY": ""}, "import os\nos.environ['GEMINI_API_KEY'] = ''\nimport dotenv\ndotenv.load_dotenv = lambda *a, **k: None\nimport service", expect_ok=False)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn("Missing environment variable: GEMINI_API_KEY", p.stderr)


class SecondCheck(unittest.TestCase):
    def test_one_call_drops_the_questions_the_solver_disagrees_with_and_counts_them(self):
        r = run(PROD, SETUP + """
import gemini
from autogen_core.models import CreateResult, RequestUsage
asked = []
q = lambda i: {"type": "mcq", "topic": "T", "q": "Q%d" % i, "options": ["a", "b", "c", "d"], "answer": i % 4, "explanation": "e", "approaches": []}
service.crew_run = lambda m, job=None: {"summary": "s", "outline": [], "cards": [], "mcqs": [q(0), q(1), q(2)], "covered": 1, "total": 1}
async def fake(self, messages, **kw):
    asked.append(str(messages[-1].content))
    return CreateResult(finish_reason="stop", content=json.dumps({"answers": [{"id": 0, "options": [0], "value": 0}, {"id": 1, "options": [3], "value": 0}, {"id": 2, "options": [2], "value": 0}]}), usage=RequestUsage(prompt_tokens=1, completion_tokens=1), cached=False)
gemini.make_client = lambda *a, **k: None
service.GeminiClient.create = fake
out = c.post("/summarise", json={"text": "x" * 300}, headers={"x-agents-token": "test-agents-token-12345"}).json()
print(json.dumps([[x["q"] for x in out["mcqs"]], out["solver"], len(asked), '"answer"' in asked[0] or "explanation" in asked[0]]))
""")
        self.assertEqual(r, [["Q0", "Q2"], {"checked": 3, "dropped": 1}, 1, False])


if __name__ == "__main__":
    unittest.main()
