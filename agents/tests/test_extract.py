"""Reading lecture files. Fixtures are made by code and the model is a stand-in, so no key or network is used."""
import os, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
import extract, fixtures
from test_service import PROD, SETUP, run

LINE = "Entropy of an isolated system never decreases during any process that takes place in it. "


def read(ext: str, data: bytes):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "f." + ext)
        with open(path, "wb") as f:
            f.write(data)
        return extract.read(ext, path)


class Reading(unittest.TestCase):
    def refused(self, ext, data, words):
        with self.assertRaises(extract.Refused) as e:
            read(ext, data)
        self.assertIn(words, str(e.exception))

    def test_a_text_pdf_is_read_here_page_by_page(self):
        r = read("pdf", fixtures.text_pdf([LINE * 4, LINE * 5]))
        self.assertEqual([(p["n"], p["route"]) for p in r["pages"]], [(1, "local"), (2, "local")])
        self.assertIn("Entropy", r["pages"][0]["text"])

    def test_an_image_only_pdf_is_left_for_the_model(self):
        r = read("pdf", fixtures.image_pdf([["Ohm law"], ["Kirchhoff laws"]]))
        self.assertEqual([p["route"] for p in r["pages"]], ["weak", "weak"])

    def test_text_from_a_legacy_font_or_full_of_junk_is_not_trusted(self):
        self.assertTrue(extract.junk("Hkkjr dk lafo/kku fdlh Hkh ns'k ds fy, egRoiw.kZ gS vkSj mlds fl)kar " * 6))
        self.assertTrue(extract.junk("(cid:3)(cid:41)(cid:7) " * 20))
        self.assertFalse(extract.junk(LINE * 5))
        self.assertFalse(extract.junk("ऊष्मागतिकी का दूसरा नियम। " * 20))

    def test_a_docx_keeps_headings_and_sections(self):
        r = read("docx", fixtures.docx([("Heading1", "Waves"), ("", "A wave carries energy. " * 80), ("Heading1", "Optics"), ("", "Light bends. " * 80)]))
        self.assertEqual(r["unit"], "section")
        self.assertEqual(len(r["pages"]), 2)
        self.assertTrue(r["pages"][0]["text"].startswith("# Waves"))
        self.assertIn("Optics", r["pages"][1]["text"])

    def test_a_pptx_keeps_one_page_per_slide(self):
        r = read("pptx", fixtures.pptx(["Cells: The unit of life", "Tissues: Groups of cells"]))
        self.assertEqual((r["unit"], len(r["pages"])), ("slide", 2))
        self.assertIn("Tissues", r["pages"][1]["text"])

    def test_a_zip_bomb_and_a_crowded_archive_are_refused(self):
        self.refused("docx", fixtures.zip_bomb(), "more than 200 MB")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "f.docx")
            with open(path, "wb") as f:
                f.write(fixtures.docx([("", "x")]))
            with self.assertRaises(extract.Refused) as e:
                extract.check_office(path, "docx", entries=3)
            self.assertIn("limit is 3", str(e.exception))

    def test_more_pages_than_the_limit_are_refused(self):
        self.refused("pdf", fixtures.text_pdf(["x"] * 301), "301 pages. The limit is 300")

    def test_a_false_extension_and_a_damaged_file_are_refused(self):
        self.refused("pdf", b"PK\x03\x04 not a pdf", "not really a .pdf file")
        self.refused("pdf", b"%PDF-1.4 cut off", "could not be opened")


class Routes(unittest.TestCase):
    def test_extraction_runs_in_a_child_process_and_refuses_sixty_megabytes(self):
        with tempfile.TemporaryDirectory() as d:
            files = {"text.pdf": fixtures.text_pdf([LINE * 4] * 3), "deck.pptx": fixtures.pptx(["One: two"]), "bomb.docx": fixtures.zip_bomb()}
            for name, data in files.items():
                with open(os.path.join(d, name), "wb") as f:
                    f.write(data)
            r = run(PROD, SETUP + f"""
h = {{"x-agents-token": "test-agents-token-12345"}}
post = lambda ext, data: c.post("/extract?ext=" + ext, content=data, headers=h)
ok, deck, bomb = [post(n.split(".")[1], open({d!r} + "/" + n, "rb").read()) for n in ("text.pdf", "deck.pptx", "bomb.docx")]
big = post("pdf", b"%PDF-1.4" + bytes(60 * 1024 * 1024))
print(json.dumps([ok.status_code, len(ok.json()["pages"]), deck.status_code, deck.json()["unit"], bomb.status_code, bomb.json()["detail"], big.status_code, big.json()["detail"], c.post("/extract?ext=pdf", content=b"x").status_code, len(service.RUNNING)]))
""")
        self.assertEqual(r[:4], [200, 3, 200, "slide"])
        self.assertEqual(r[4], 422)
        self.assertIn("200 MB", r[5])
        self.assertEqual(r[6], 413)
        self.assertIn("larger than 50 MB", r[7])
        self.assertEqual(r[8:], [401, 0])

    def test_one_account_cannot_hold_both_reading_slots(self):
        """Two files from one account and one from another, each held open in the reader. The names are read in the order in which reading began."""
        r = run(PROD, SETUP + """
import httpx
began, doors = [], {}
async def reader(ext, path, job, *rest):
    name = open(path).read(); began.append(name); await doors[name].wait()
    return {"unit": "page", "pages": [], "routes": {}, "failed": 0}
service.read_file_pages = reader
async def main():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=service.app), base_url="http://agents") as h:
        def send(name, account):
            doors[name] = asyncio.Event()
            return asyncio.create_task(h.post("/extract?ext=csv", content=name.encode(), headers={"x-agents-token": "test-agents-token-12345", **({"x-account": account} if account else {})}))
        one, two = send("a1", "a" * 32), None
        await asyncio.sleep(.1); two = send("a2", "a" * 32)
        await asyncio.sleep(.1); other = send("b1", "b" * 32)
        await asyncio.sleep(.2); together = list(began)
        doors["b1"].set(); served = (await asyncio.wait_for(other, 2)).status_code if "b1" in began else None
        doors["a1"].set(); await one; await asyncio.sleep(.1); after = list(began)
        doors["a2"].set(); doors["b1"].set(); codes = [(await t).status_code for t in (one, two, other)]
        gone = send("c1", "c" * 32); await asyncio.sleep(.1); waiting = send("c2", "c" * 32); await asyncio.sleep(.1)
        waiting.cancel(); await asyncio.sleep(.1); doors["c1"].set(); await gone
        plain = [send("d1", None), send("d2", None)]; await asyncio.sleep(.1); unnamed = sorted(began[-2:])
        doors["d1"].set(); doors["d2"].set(); await asyncio.gather(*plain)
        print(json.dumps([together, served, after, codes, unnamed, len(getattr(service, "READERS", {}))]))
asyncio.run(main())
""")
        self.assertEqual(r[0], ["a1", "b1"], "the second file of one account waits, and another account is served")
        self.assertEqual(r[1:4], [200, ["a1", "b1", "a2"], [200, 200, 200]])
        self.assertEqual(r[4:], [["d1", "d2"], 0], "a caller that names no account is served as before, and nothing is left behind")

    def test_weak_pages_are_read_in_one_call_and_the_uploaded_file_is_deleted(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "scan.pdf"), "wb") as f:
                f.write(fixtures.image_pdf([["one"], ["two"], ["three"]]))
            r = run(PROD, SETUP + f"""
import gemini, pypdfium2
seen, gone = {{}}, []
class Files:
    async def upload(self, file, config):
        seen["pages"], seen["mime"] = len(pypdfium2.PdfDocument(file)), config["mime_type"]
        return type("F", (), {{"name": "files/1"}})()
    async def delete(self, name): gone.append(name)
class Models:
    async def generate_content(self, model, contents, config):
        seen["calls"] = seen.get("calls", 0) + 1
        return type("R", (), {{"text": json.dumps({{"pages": [{{"page": 1, "text": "second"}}, {{"page": 2, "text": "third"}}, {{"page": 9, "text": "no such page"}}]}})}})()
class Aio:
    files, models = Files(), Models()
    async def aclose(self): pass
gemini.make_client = lambda: type("C", (), {{"aio": Aio()}})()
os.environ.pop("GEMINI_VERTEX_EXPRESS", None)
h = {{"x-agents-token": "test-agents-token-12345"}}
out = c.post("/read-pages?ext=pdf&pages=2,3", content=open({d!r} + "/scan.pdf", "rb").read(), headers=h)
many = c.post("/read-pages?ext=pdf&pages=" + ",".join(map(str, range(1, 22))), content=b"%PDF-", headers=h)
print(json.dumps([out.status_code, out.json()["pages"], seen, gone, many.status_code]))
""".replace("import gemini, pypdfium2", "import os, gemini, pypdfium2"))
        self.assertEqual(r[0], 200)
        self.assertEqual(r[1], [{"n": 2, "text": "second"}, {"n": 3, "text": "third"}])
        self.assertEqual(r[2], {"pages": 2, "mime": "application/pdf", "calls": 1})
        self.assertEqual(r[3], ["files/1"])
        self.assertEqual(r[4], 422)

    def test_the_picture_of_a_page_is_given_only_to_the_api(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "scan.pdf"), "wb") as f:
                f.write(fixtures.image_pdf([["one"], ["two"]]))
            r = run(PROD, SETUP + f"""
data, h = open({d!r} + "/scan.pdf", "rb").read(), {{"x-agents-token": "test-agents-token-12345"}}
ask = lambda q, headers=h: c.post("/page-picture?" + q, content=data, headers=headers)
good = ask("ext=pdf&page=2")
print(json.dumps([good.status_code, good.headers["content-type"], good.content[:3].hex(), ask("ext=pdf&page=0").status_code, ask("ext=docx&page=1").status_code, ask("ext=pdf&page=9").status_code, ask("ext=pdf&page=1", {{}}).status_code]))
""")
        self.assertEqual(r, [200, "image/jpeg", "ffd8ff", 422, 422, 422, 401])

    def test_one_call_notes_several_parts(self):
        r = run(PROD, SETUP + """
import gemini
from autogen_core.models import CreateResult, RequestUsage
asked = []
async def fake(self, messages, **kw):
    asked.append(str(messages[-1].content))
    return CreateResult(finish_reason="stop", content=json.dumps({"chunks": [{"id": 0, "notes": "first"}, {"id": 1, "notes": "second"}]}), usage=RequestUsage(prompt_tokens=1, completion_tokens=1), cached=False)
gemini.make_client = lambda *a, **k: None
service.GeminiClient.create = fake
h = {"x-agents-token": "test-agents-token-12345"}
out = c.post("/digest", json={"chunks": [{"id": 0, "text": "[Page 1] heat"}, {"id": 1, "text": "[Page 2] work"}]}, headers=h)
print(json.dumps([out.status_code, out.json()["chunks"], len(asked), "heat" in asked[0] and "work" in asked[0]]))
""")
        self.assertEqual(r, [200, [{"id": 0, "notes": "first"}, {"id": 1, "notes": "second"}], 1, True])


if __name__ == "__main__":
    unittest.main()
