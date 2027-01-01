"""Text from a lecture file, with page and slide markers. No model calls and no network.

The service runs this in a child process, so that a file that hangs or swells cannot take the service with it:
    python extract.py read  <ext> <file> <out.json>            pages of text; progress lines on stdout
    python extract.py split <ext> <file> <out.pdf> <1,2,3>     a PDF holding only those pages
    python extract.py picture <ext> <file> <out.jpg> <n>    one page, or the picture itself, as a JPEG to be shown beside its text
    python extract.py pages <ext> <file> - <from> <only> <language> <every>
                                                               one JSON line per page as it is read: {"start": n}, then {"page": n, "result": {...}};
                                                               the supervisor in service.py skips a page that hangs or crashes and starts again after it

PDF pages go through the cascade in cascade.py (text layer, layout engine, local OCR, then the model). Correct reading of every file is not guaranteed.
"""
import json, os, re, sys, threading, time, unicodedata, zipfile

os.environ["ORT_DISABLE_TELEMETRY"] = "1"     # the OCR library reports to its maker unless told not to before it is imported

OFFICE = ("docx", "pptx", "xlsx")
SHEETS, ROWS, COLUMNS = 20, 2000, 50   # the most of each read from one spreadsheet
IMAGES = ("png", "jpg", "jpeg")
WEAK_CHARS = 200            # a PDF page with less text than this is probably a picture of text
SECTION_CHARS = 3000        # a DOCX has no pages: one section of about this size counts as one
REOPEN_EVERY = 50          # pages read before the PDF is opened afresh


def number(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


def max_pages() -> int:
    return number("MAX_PAGES", 300)


class Refused(Exception):
    """A file that will not be read. The message says which limit and what to do."""


def check_magic(ext: str, head: bytes) -> None:
    ok = (b"%PDF-" in head[:1024] if ext == "pdf" else
          head.startswith(b"PK\x03\x04") if ext in OFFICE else
          b"\x00" not in head if ext == "csv" else
          head.startswith(b"\x89PNG\r\n\x1a\n") if ext == "png" else
          head.startswith(b"\xff\xd8\xff") if ext in IMAGES else False)
    if not ok:
        raise Refused(f"That file is not really a .{ext} file. Save it again in that format, or upload it under its true name.")


def check_office(path: str, ext: str, unzipped_mb: int | None = None, entries: int | None = None) -> None:
    limit, most = (unzipped_mb or number("MAX_UNZIPPED_MB", 200)), (entries or number("MAX_ZIP_ENTRIES", 2000))
    try:
        with zipfile.ZipFile(path) as z:
            items = z.infolist()
    except zipfile.BadZipFile:
        raise Refused("That file is damaged and could not be opened. Save it again and upload it.")
    if len(items) > most:
        raise Refused(f"That file holds {len(items)} parts; the limit is {most}. Split the document and upload the parts.")
    if sum(i.file_size for i in items) > limit * 1024 * 1024:
        raise Refused(f"That file expands to more than {limit} MB, which is the limit. Save it with fewer or smaller pictures and upload it again.")
    folder = {"docx": "word/", "pptx": "ppt/", "xlsx": "xl/"}[ext]
    if ext == "xlsx" and any(i.filename.lower().endswith("vbaproject.bin") for i in items):
        raise Refused("That workbook holds macros, which are not read. Save it as a plain .xlsx workbook and upload it again.")
    if not any(i.filename.startswith(folder) for i in items):
        raise Refused(f"That file is not really a .{ext} file. Save it again in that format, or upload it under its true name.")


def junk(text: str) -> bool:
    """Whether the text layer is unusable: many unreadable marks, or the vowel-less letter runs that legacy Hindi and Telugu fonts give."""
    if not text:
        return False
    bad = text.count("�") + 5 * text.count("(cid:") + sum(1 for c in text if unicodedata.category(c) in ("Co", "Cn") or (c < " " and c not in "\n\r\t\f"))
    if bad / len(text) > 0.05:
        return True
    words = re.findall(r"[A-Za-z]{3,}", text)
    return len(words) >= 30 and sum(1 for w in words if not re.search(r"[aeiouyAEIOUY]", w)) / len(words) > 0.3


def too_many(n: int, unit: str) -> None:
    if n > max_pages():
        raise Refused(f"That file has {n} {unit}s. The limit is {max_pages()}. Split it, then upload the parts.")


def open_pdf(path: str):
    import pypdfium2 as pdfium
    try:
        pdf = pdfium.PdfDocument(path)
        n = len(pdf)
    except pdfium.PdfiumError as e:
        if "password" in str(e).lower():
            raise Refused("That PDF is protected by a password. Remove the password and upload it again.")
        raise Refused("That PDF could not be opened: it is damaged or has no pages. Save it again and upload it.")
    if not n:
        raise Refused("That PDF has no pages. Check the file and upload it again.")
    return pdf, n


def fault(n: int) -> None:
    """Test hook only (FOCUSFLOW_TEST=1): EXTRACT_FAULT="hang:3,crash:5" makes page 3 hang and page 5 end the process."""
    if os.getenv("FOCUSFLOW_TEST") != "1":
        return
    for item in os.getenv("EXTRACT_FAULT", "").split(","):
        kind, _, page = item.partition(":")
        if page.isdigit() and int(page) == n:
            if kind == "hang":
                time.sleep(3600)
            if kind == "crash":
                os._exit(139)


def read_pdf(path: str, report, language: str = "English", every: bool = False, start: int = 1, only: list[int] | None = None, emit=None) -> dict:
    """Pages through the cascade. With emit, each page is handed on as soon as it is read and not kept, so memory does not grow with pages."""
    import cascade
    pdf, n = open_pdf(path)
    too_many(n, "page")
    pages = []
    for k, p in enumerate(sorted(x for x in only if 1 <= x <= n) if only else range(max(1, start), n + 1)):
        if k and k % REOPEN_EVERY == 0:      # PDFium keeps what it parsed for the whole document; reopening bounds memory on long files
            pdf.close()
            pdf, _ = open_pdf(path)
        if emit:
            emit({"start": p, "of": n})
        fault(p)
        try:
            page = cascade.read_page(pdf, p - 1, language, every)
        except cascade.TooManyPixels as e:
            page = {"n": p, "text": "", "route": "failed", "why": str(e)}
        except Exception as e:                 # one bad page does not lose the rest; the model may still read it
            page = {"n": p, "text": "", "route": "weak", "why": f"not readable locally ({type(e).__name__})"}
        if emit:
            emit({"page": p, "of": n, "result": page})
        else:
            pages.append(page)
        report(p, n)
    return {"unit": "page", "pages": pages, "of": n}


def converted(path: str, ext: str) -> str:
    """MarkItDown's converter for this one format, on an open stream: no format guessing, no links followed."""
    from markitdown import StreamInfo
    from markitdown.converters import DocxConverter, PptxConverter
    converter = DocxConverter() if ext == "docx" else PptxConverter()
    with open(path, "rb") as f:
        return converter.convert(f, StreamInfo(extension="." + ext)).markdown


def sections(markdown: str) -> list[str]:
    """A DOCX in parts of about one page each, cut before headings where possible."""
    parts, now = [], ""
    for block in re.split(r"\n(?=#{1,6} )|\n\n", markdown):
        heading = block.startswith("#")
        if now and (len(now) + len(block) > SECTION_CHARS or (heading and len(now) > SECTION_CHARS // 3)):
            parts.append(now)
            now = ""
        while len(block) > SECTION_CHARS:      # one very long paragraph
            cut = block.rfind(" ", 0, SECTION_CHARS)
            cut = cut if cut > 0 else SECTION_CHARS
            parts.append(block[:cut])
            block = block[cut:].strip()
        now = f"{now}\n\n{block}" if now else block
    return [p.strip() for p in [*parts, now] if p.strip()]


def cell(v) -> str:
    """One stored value as table text: no formula is worked out and no link is followed."""
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).replace("|", "\\|").replace("\n", " ").strip()[:200]


def table(rows: list[list]) -> str:
    rows = [r for r in rows if any(c != "" for c in r)]
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    rows = [r + [""] * (width - len(r)) for r in rows]
    return "\n".join(["| " + " | ".join(rows[0]) + " |", "|" + " --- |" * width, *("| " + " | ".join(r) + " |" for r in rows[1:])])


def read_sheets(path: str, ext: str, report) -> dict:
    """One sheet per unit, as a Markdown table: at most 20 sheets, 2,000 rows and 50 columns each. Stored values only (formulas are
    not worked out), and external links are never followed. CSV is one sheet."""
    sheets, cut = [], False
    if ext == "csv":
        import csv
        with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
            rows = []
            for i, r in enumerate(csv.reader(f)):
                if i >= ROWS:
                    cut = True
                    break
                cut = cut or len(r) > COLUMNS
                rows.append([cell(c) for c in r[:COLUMNS]])
        sheets.append(("Sheet", rows))
    else:
        check_office(path, ext)
        from openpyxl import load_workbook
        try:
            book = load_workbook(path, read_only=True, data_only=True, keep_links=False, keep_vba=False)
        except Exception:
            raise Refused("That workbook could not be read. Open it, save it again as .xlsx and upload the new copy.")
        try:
            cut = len(book.worksheets) > SHEETS
            for ws in book.worksheets[:SHEETS]:
                rows = []
                for i, r in enumerate(ws.iter_rows(values_only=True)):
                    if i >= ROWS:
                        cut = True
                        break
                    cut = cut or len(r) > COLUMNS
                    rows.append([cell(c) for c in r[:COLUMNS]])
                sheets.append((ws.title, rows))
        finally:
            book.close()
    pages = [{"n": i + 1, "text": f"## {name}\n\n{table(rows)}".strip(), "route": "local", "headings": [{"level": 2, "title": name}]}
             for i, (name, rows) in enumerate(sheets) if table(rows)]
    if not pages:
        raise Refused("That spreadsheet has no values to study from.")
    report(len(pages), len(pages))
    return {"unit": "sheet", "pages": pages, "of": len(pages), **({"cut": f"Only the first {SHEETS} sheets, {ROWS:,} rows and {COLUMNS} columns of each were read."} if cut else {})}


def read_office(path: str, ext: str, report, language: str = "English") -> dict:
    if ext == "xlsx":
        return read_sheets(path, ext, report)
    check_office(path, ext)
    try:
        markdown = converted(path, ext)
    except Exception:
        raise Refused(f"That .{ext} file could not be read. Open it, save it again and upload the new copy.")
    if ext == "pptx":
        markdown = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", markdown)     # a picture's file name is not material; its words are read below
        texts = [t.strip() for t in re.split(r"<!--\s*Slide number:\s*\d+\s*-->", markdown)[1:]]
        unit = "slide"
        too_many(len(texts), unit)
        return {"unit": unit, "pages": picture_slides(path, texts, language), "of": len(texts)}
    else:
        texts, unit = sections(markdown), "section"
    too_many(len(texts), unit)
    report(len(texts), len(texts))
    return {"unit": unit, "pages": [{"n": i + 1, "text": t, "route": "local"} for i, t in enumerate(texts)]}


def picture_slides(path: str, texts: list[str], language: str) -> list[dict]:
    """Slides: speaker notes and tables come from MarkItDown. A slide whose only content is pictures is read by local OCR,
    and sent to the model when that reading is not trusted."""
    from pptx import Presentation
    from PIL import Image
    import io, cascade
    pages = []
    for i, (slide, text) in enumerate(zip(Presentation(path).slides, texts)):
        own = re.sub(r"(?s)### Notes:.*", "", text)
        words = re.sub(r"[#*|\-\s]", "", own)
        page = {"n": i + 1, "text": text, "route": "local"}
        if len(words) < 20:
            pics = [s for s in slide.shapes if getattr(s, "shape_type", None) == 13]     # MSO_SHAPE_TYPE.PICTURE
            if pics:
                got = []
                for pic in pics[:4]:
                    try:
                        image = Image.open(io.BytesIO(pic.image.blob))
                        if image.size[0] * image.size[1] <= cascade.max_pixels():
                            r = cascade.ocr_picture(image, language)
                            if r:
                                got.append(r["text"])
                    except Exception:
                        continue
                page.update({"text": "\n\n".join([*got, text]).strip(), "route": "ocr"} if got else {"route": "weak", "why": "a slide of pictures that local OCR could not read"})
        pages.append(page)
    return pages


def open_picture(path: str):
    from PIL import Image
    import cascade
    most = cascade.max_pixels()         # a larger picture is refused before it is decoded
    try:
        image = Image.open(path)        # reads the header only
        wide, high = image.size
        if wide * high > most:
            raise Refused(f"That picture is {wide} by {high} pixels, more than {most // 1_000_000} megapixels. Make it smaller and upload it again.")
        image.load()
    except Refused:
        raise
    except Image.DecompressionBombError:
        raise Refused(f"That picture is more than {most // 1_000_000} megapixels. Make it smaller and upload it again.")
    except Exception:
        raise Refused("That picture is damaged and could not be opened. Save it again and upload it.")
    return image


def upright(path: str, ext: str, out: str) -> None:
    """A photograph turned the way it was taken (the camera records that beside the pixels), with nothing else it recorded."""
    from PIL import ImageOps
    image = ImageOps.exif_transpose(open_picture(path))
    if ext != "png" and image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    image.save(out, "PNG" if ext == "png" else "JPEG", **({} if ext == "png" else {"quality": 90}))


def read(ext: str, path: str, report=lambda i, n: None, language: str = "English", every: bool = False, start: int = 1, only=None, emit=None) -> dict:
    with open(path, "rb") as f:
        check_magic(ext, f.read(1024))
    if ext == "pdf":
        return read_pdf(path, report, language, every, start, only, emit)
    if ext in OFFICE:
        return read_office(path, ext, report, language)
    if ext == "csv":
        return read_sheets(path, ext, report)
    picture = open_picture(path)
    import cascade
    look = cascade.looks(picture) if every else None      # before it is read: the reader makes the picture smaller in place
    try:
        r = cascade.ocr_picture(picture, language)
    except Exception:
        r = None
    page = {"n": 1, "text": r["text"], "route": "ocr", "confidence": r["confidence"]} if r else {"n": 1, "text": "", "route": "weak", "why": "a picture that local OCR could not read"}
    if every and r:      # read here first, as a page of a PDF is
        page.update(held="ocr", route="weak", why="to be read by the model, as asked")
    if look:
        page["look"] = look
    return {"unit": "page", "pages": [page], "of": 1}


SHOWN = 1600      # pixels: the longest side of a page shown on the screen


def picture(path: str, ext: str, out: str, n: int) -> None:
    """One page of a PDF, or an uploaded picture turned upright, as a JPEG with nothing the camera recorded."""
    from PIL import ImageOps
    if ext == "pdf":
        import cascade
        pdf, of = open_pdf(path)
        if not 1 <= n <= of:
            raise Refused("That page is not in the file.")
        page = pdf[n - 1]
        import pypdfium2.raw as raw
        if any(w * h > cascade.max_pixels() for w, h in (o.get_px_size() for o in page.get_objects(max_depth=cascade.NESTED) if o.type == raw.FPDF_PAGEOBJ_IMAGE)):
            raise Refused("That page holds a picture that is too large to show.")
        image = page.render(scale=min(3, SHOWN / max(*page.get_size(), 1))).to_pil()
    else:
        image = ImageOps.exif_transpose(open_picture(path))
    image = image.convert("RGB")
    image.thumbnail((SHOWN, SHOWN))
    image.save(out, "JPEG", quality=82)


def split(path: str, out: str, wanted: list[int]) -> None:
    import pypdfium2 as pdfium
    pdf, n = open_pdf(path)
    part = pdfium.PdfDocument.new()
    part.import_pages(pdf, [p - 1 for p in wanted if 1 <= p <= n])
    part.save(out)


def memory_mb() -> int:
    return number("EXTRACT_MEMORY_MB", 1024)


def memory_used(status: str = "/proc/self/status") -> int:
    """Bytes of memory. On Linux, what this process holds now: there ru_maxrss starts at the peak of the process that started this one. Elsewhere, and if
    that file cannot be used, this process's peak."""
    if sys.platform == "linux":
        try:
            with open(status, "rb") as f:
                for line in f:
                    if line.startswith(b"VmRSS:"):
                        return int(line.split()[1]) * 1024
        except (OSError, ValueError, IndexError):
            pass
    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * (1 if sys.platform == "darwin" else 1024)


def guard_memory() -> None:
    """Ends this process if it grows past the limit. A watcher is used because macOS does not enforce an address-space limit."""
    limit, began = memory_mb() * 1024 * 1024, time.monotonic()

    def watch():
        while True:
            used = memory_used()
            if used > limit:
                os.write(2, f"\nmemory guard: {used >> 20} MB used, limit {limit >> 20} MB, {time.monotonic() - began:.2f} s after the start\n".encode())
                os._exit(137)
            time.sleep(0.01)      # packed content can grow by several gigabytes in a second

    threading.Thread(target=watch, daemon=True).start()


def main(argv: list[str]) -> int:
    mode, ext, path, out = argv[:4]
    if sys.platform != "win32":
        guard_memory()
    try:
        if mode == "split":
            split(path, out, [int(x) for x in argv[4].split(",")])
            return 0
        if mode == "picture":
            picture(path, ext, out, int(argv[4]))
            return 0
        if mode == "upright":
            upright(path, ext, out)
            return 0
        if mode == "pages":
            start, only, language, every = int(argv[4] or 1), [int(x) for x in argv[5].split(",") if x], argv[6], argv[7] == "1"
            say = lambda m: print(json.dumps(m, ensure_ascii=False), flush=True)
            result = read(ext, path, lambda i, n: None, language, every, start, only or None, say if ext == "pdf" else None)
            if ext != "pdf":
                for p in result["pages"]:
                    say({"page": p["n"], "of": result["of"], "result": p})
            say({"done": True, "unit": result["unit"], "of": result["of"]})
            return 0
        result = read(ext, path, lambda i, n: print(json.dumps({"page": i, "of": n}), flush=True))
    except Refused as e:
        if mode == "pages":
            print(json.dumps({"error": str(e)}), flush=True)
            return 0
        if mode != "read":
            print(f"refused: {e}", file=sys.stderr)
            return 3
        result = {"error": str(e)}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
