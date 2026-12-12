"""Text from a lecture file, with page and slide markers. No model calls and no network.

The service runs this in a child process, so that a file that hangs or swells cannot take the service with it:
    python extract.py read  <ext> <file> <out.json>            pages of text; progress lines on stdout
    python extract.py split <ext> <file> <out.pdf> <1,2,3>     a PDF holding only those pages

Docling could replace this module: anything that returns {"unit": ..., "pages": [{"n", "text", "route"}]} fits the same place.
"""
import json, os, re, sys, threading, time, unicodedata, zipfile

OFFICE = ("docx", "pptx")
IMAGES = ("png", "jpg", "jpeg")
WEAK_CHARS = 200            # a PDF page with less text than this is probably a picture of text
SECTION_CHARS = 3000        # a DOCX has no pages: one section of about this size counts as one
MAX_PIXELS = 60_000_000     # a larger picture is refused before it is decoded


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
    folder = "word/" if ext == "docx" else "ppt/"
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


def read_pdf(path: str, report) -> dict:
    pdf, n = open_pdf(path)
    too_many(n, "page")
    pages = []
    for i in range(n):
        try:
            text = pdf[i].get_textpage().get_text_bounded().replace("\r", "").strip()
            pages.append({"n": i + 1, "text": text, "route": "weak" if len(text) < WEAK_CHARS or junk(text) else "local"})
        except Exception:                      # one bad page does not lose the rest
            pages.append({"n": i + 1, "text": "", "route": "weak"})
        report(i + 1, n)
    return {"unit": "page", "pages": pages}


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


def read_office(path: str, ext: str, report) -> dict:
    check_office(path, ext)
    try:
        markdown = converted(path, ext)
    except Exception:
        raise Refused(f"That .{ext} file could not be read. Open it, save it again and upload the new copy.")
    if ext == "pptx":
        markdown = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", markdown)     # pictures on slides have no words to study
        texts = [t.strip() for t in re.split(r"<!--\s*Slide number:\s*\d+\s*-->", markdown)[1:]]
        unit = "slide"
    else:
        texts, unit = sections(markdown), "section"
    too_many(len(texts), unit)
    report(len(texts), len(texts))
    return {"unit": unit, "pages": [{"n": i + 1, "text": t, "route": "local"} for i, t in enumerate(texts)]}


def open_picture(path: str):
    from PIL import Image
    try:
        image = Image.open(path)        # reads the header only
        wide, high = image.size
        if wide * high > MAX_PIXELS:
            raise Refused(f"That picture is {wide} by {high} pixels, more than {MAX_PIXELS // 1_000_000} megapixels. Make it smaller and upload it again.")
        image.load()
    except Refused:
        raise
    except Image.DecompressionBombError:
        raise Refused(f"That picture is more than {MAX_PIXELS // 1_000_000} megapixels. Make it smaller and upload it again.")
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


def read(ext: str, path: str, report=lambda i, n: None) -> dict:
    with open(path, "rb") as f:
        check_magic(ext, f.read(1024))
    if ext == "pdf":
        return read_pdf(path, report)
    if ext in OFFICE:
        return read_office(path, ext, report)
    open_picture(path)
    return {"unit": "page", "pages": [{"n": 1, "text": "", "route": "weak"}]}   # a picture: only the model can read it


def split(path: str, out: str, wanted: list[int]) -> None:
    import pypdfium2 as pdfium
    pdf, n = open_pdf(path)
    part = pdfium.PdfDocument.new()
    part.import_pages(pdf, [p - 1 for p in wanted if 1 <= p <= n])
    part.save(out)


def guard_memory() -> None:
    """Ends this process if it grows past the limit. A watcher is used because macOS does not enforce an address-space limit."""
    import resource
    limit = number("EXTRACT_MEMORY_MB", 1536) * 1024 * 1024
    unit = 1 if sys.platform == "darwin" else 1024

    def watch():
        while True:
            if resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * unit > limit:
                os._exit(137)
            time.sleep(0.1)

    threading.Thread(target=watch, daemon=True).start()


def main(argv: list[str]) -> int:
    mode, ext, path, out = argv[:4]
    if sys.platform != "win32":
        guard_memory()
    try:
        if mode == "split":
            split(path, out, [int(x) for x in argv[4].split(",")])
            return 0
        if mode == "upright":
            upright(path, ext, out)
            return 0
        result = read(ext, path, lambda i, n: print(json.dumps({"page": i, "of": n}), flush=True))
    except Refused as e:
        if mode != "read":
            print(str(e), file=sys.stderr)
            return 3
        result = {"error": str(e)}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
