"""Per-page reading of a PDF: the cheapest reader that reads the page well enough, decided page by page.

    1. text layer (pypdfium2)            route "local"
    2. layout engine (EdgeParse)         route "layout": pages with headings, tables, columns or formulas, when DOC_ENGINE=deep
    3. local OCR (RapidOCR)              route "ocr":    pages without a usable text layer
    4. the model reads the page picture  route "weak":   anything still low in confidence; the API sends these to /read-pages
A page that hangs or crashes is skipped by the supervisor in service.py and comes back as route "failed" with its reason.

Confidence (0 to 1) comes from the amount of text, the share of unreadable marks, how much of the page is pictures, the density of
maths symbols (a text layer loses the layout of formulas) and, after OCR, the engine's own confidence. The engines were chosen by the
bake-off in tests/fixtures/bakeoff.py (.claude/plan/BAKEOFF.md): code-made fixtures only, so correct reading of every file is not guaranteed.

Settings (environment):
  DOC_ENGINE     light (text layer and OCR) or deep (also the layout engine; default)
  OCR_MIN        lowest OCR confidence kept locally (default 0.80)
  TEXT_MIN       lowest text-layer confidence kept locally (default 0.35)
"""
import os, re, tempfile, unicodedata

MATHS = set("∑∫∮√∛≤≥≠≈≡±∓×÷∞∂∇∆∏∀∃∈∉⊂⊃⊆⊇∪∩→←↔⇒⇔αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ")
NESTED = 50         # how deep pictures inside drawings inside drawings are looked for; PDFium itself stops earlier
LONGEST = 2800      # pixels: the longest side a page or picture has when it is read by local OCR; an A4 page is 1,684
_ocr = {}


class TooManyPixels(Exception):
    """A page whose picture is over MAX_MEGAPIXELS. It is not decoded here and not sent to the model."""


def max_pixels() -> int:
    try:
        return max(1, int(os.getenv("MAX_MEGAPIXELS", "50"))) * 1_000_000
    except ValueError:
        return 50_000_000


def drawing_scale(wide: float, high: float) -> float:
    """Twice the size of the page, or less where the page is so large that its drawing would pass LONGEST."""
    return min(2, LONGEST / max(wide, high, 1))


def engine() -> str:
    return "light" if os.getenv("DOC_ENGINE", "deep").lower() == "light" else "deep"


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except ValueError:
        return default


def junk_share(text: str) -> float:
    if not text:
        return 0.0
    bad = text.count("�") + 5 * text.count("(cid:") + sum(1 for c in text if unicodedata.category(c) in ("Co", "Cn") or (c < " " and c not in "\n\r\t\f"))
    return min(1.0, bad / len(text))


def signals(page, text: str) -> dict:
    """What the page itself says about how well its text layer can be trusted."""
    import pypdfium2.raw as raw
    w, h = page.get_size()
    pictures, paths, largest = 0.0, 0, 0
    for obj in page.get_objects(max_depth=NESTED):
        if obj.type == raw.FPDF_PAGEOBJ_IMAGE:
            wide, high = obj.get_px_size()          # from the file's own description of the picture: nothing is decoded
            largest = max(largest, wide * high)
        if obj.level > 1:       # deeper drawings count for the limit on pixels only
            continue
        if obj.type == raw.FPDF_PAGEOBJ_IMAGE:
            left, bottom, right, top = obj.get_bounds()
            pictures += max(0.0, right - left) * max(0.0, top - bottom)
        elif obj.type == raw.FPDF_PAGEOBJ_PATH:
            paths += 1
    chars = len(text.strip())
    return {"chars": chars, "junk": round(junk_share(text), 3), "pictures": round(min(1.0, pictures / max(1.0, w * h)), 3),
            "maths": round(sum(c in MATHS for c in text) / max(1, chars), 3), "paths": paths, "pixels": largest}


def text_confidence(s: dict) -> float:
    amount = min(1.0, s["chars"] / (400 if s["pictures"] > 0.2 else 40))     # a short page of clean text is still text; a picture with a caption is not
    clean = 1 - min(1.0, s["junk"] * 5)
    drawn = 1 - 0.6 * s["pictures"] if s["chars"] < 600 else 1.0     # a page that is mostly a picture with a caption
    maths = 1 - min(0.6, s["maths"] * 5)
    return round(amount * clean * drawn * maths, 3)


def layoutish(page, textpage, text: str, s: dict) -> bool:
    """Headings (a much larger font), tables (many ruled lines), two columns, or formulas: worth the layout engine."""
    if s["maths"] >= 0.01 or s["paths"] >= 8:
        return True
    import pypdfium2.raw as raw
    n = textpage.count_chars()
    sizes = sorted(x for x in (raw.FPDFText_GetFontSize(textpage, i) for i in range(0, n, max(1, n // 400))) if x > 0)
    if sizes and sizes[-1] >= 1.3 * sizes[len(sizes) // 2]:
        return True
    w, _ = page.get_size()
    lines = [l for l in text.splitlines() if l.strip()]
    if len(lines) >= 8 and sum(len(l) for l in lines) / len(lines) < 55:     # short lines across the page: possibly columns
        left = textpage.get_text_bounded(right=w / 2 - 6).strip()
        right = textpage.get_text_bounded(left=w / 2 + 6).strip()
        return len(left) > 200 and len(right) > 200
    return False


def layout(pdf, i: int) -> str:
    """One page through the layout engine, as a file of its own: the engine works through the whole file it is given, whatever pages are asked for."""
    import edgeparse
    import pypdfium2 as pdfium
    with tempfile.TemporaryDirectory() as folder:
        path, one = os.path.join(folder, "page.pdf"), pdfium.PdfDocument.new()
        try:
            one.import_pages(pdf, [i])
            one.save(path)
        finally:
            one.close()
        return edgeparse.convert(path, format="markdown").strip()


def ocr_engine(script: str):
    """One RapidOCR engine per script, kept for the life of the child process. Models are fetched once on first use (about 57 MB)."""
    if script not in _ocr:
        from rapidocr import RapidOCR, LangRec, OCRVersion, ModelType
        # Latin: two lines of text at a time and at most 1,400 pixels a side, so that an ordinary scan takes about 0.7 GB instead of 1.2 with the same
        # text. The Telugu models stay under 1 GB as they are, and lose confidence on a smaller page.
        params = {"Rec.rec_batch_num": 2, "Global.max_side_len": 1400} if script == "latin" else {
            "Rec.lang_type": LangRec.TE, "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.model_type": ModelType.MOBILE,
            "Det.ocr_version": OCRVersion.PPOCRV4, "Det.model_type": ModelType.MOBILE}
        _ocr[script] = RapidOCR(params=params)
    return _ocr[script]


def ocr(picture, language: str) -> tuple[str, float]:
    """Text and mean confidence. Devanagari is not read locally (local OCR measured a character error rate of 0.50 on our fixtures):
    a Hindi learner's pages go to the Latin reader, which gives a Devanagari page near-zero confidence, so the model reads it."""
    import numpy as np
    if picture.mode not in ("RGB", "RGBA", "L"):
        picture = picture.convert("RGB")
    picture.thumbnail((LONGEST, LONGEST))      # in place, so that the full-size pixels are given back before the reader needs memory
    r = ocr_engine("telugu" if language == "Telugu" else "latin")(np.asarray(picture.convert("RGB")))
    texts, scores = list(r.txts or ()), list(r.scores or ())
    return "\n".join(texts), (sum(scores) / len(scores) if scores else 0.0)


def headings_of(markdown: str) -> list[dict]:
    return [{"level": len(m.group(1)), "title": m.group(2).strip()} for m in re.finditer(r"^(#{1,6})\s+(.+)$", markdown, re.M)]


DARK, FLAT = 60, 4      # of 255: a picture whose mean brightness is under DARK is too dark; one that varies by less than FLAT has nothing on it


def looks(picture) -> str | None:
    """What a small grey copy of the picture says before anything is read: "dark", "blank" or nothing to remark on."""
    from PIL import ImageStat
    small = picture.convert("L")
    small.thumbnail((400, 400))
    stat = ImageStat.Stat(small)
    return "dark" if stat.mean[0] < DARK else "blank" if stat.stddev[0] < FLAT else None


def read_page(pdf, i: int, language: str = "English", every: bool = False) -> dict:
    """One page through the cascade. i counts from 0."""
    page = pdf[i]
    try:
        textpage = page.get_textpage()
        text = textpage.get_text_bounded().replace("\r", "").strip()
        s = signals(page, text)
        conf = text_confidence(s)
        out = {"n": i + 1, "text": text, "route": "local", "confidence": conf, "signals": s}
        if not text and next(iter(page.get_objects(max_depth=2)), None) is None:
            textpage.close()
            return {**out, "confidence": 1.0, "blank": True}      # nothing is drawn on it, so there is nothing to read
        if conf >= _float("TEXT_MIN", 0.35):
            if engine() == "deep" and s["pixels"] <= max_pixels() and layoutish(page, textpage, text, s):
                md = layout(pdf, i)
                if len(md) >= 0.8 * len(text):        # the layout engine lost nothing the text layer had
                    out.update(text=md, route="layout", headings=headings_of(md))
        else:
            if s["pixels"] > max_pixels():
                raise TooManyPixels(f"it holds a picture of {s['pixels'] / 1e6:.0f} megapixels; the limit is {max_pixels() // 1_000_000}")
            got, score = ocr(page.render(scale=drawing_scale(*page.get_size())).to_pil(), language)
            oconf = round(score * min(1.0, len(got.strip()) / 100), 3)
            out["ocr_confidence"] = oconf
            if oconf >= _float("OCR_MIN", 0.80) and len(got.strip()) > len(text):
                out.update(text=got.strip(), route="ocr", confidence=oconf)
            else:
                out.update(route="weak", why="low confidence after the text layer" + ("" if language == "Hindi" else " and local OCR"))
        if every and out["route"] != "weak":      # read here first: if the model cannot read the page, this reading stands
            out.update(held=out["route"], route="weak", why="to be read by the model, as asked")
        if every and s["pixels"] <= max_pixels():
            wide, high = page.get_size()
            look = looks(page.render(scale=min(1, 400 / max(wide, high, 1))).to_pil())
            if look:
                out["look"] = look
        textpage.close()
        return out
    finally:
        page.close()


def ocr_picture(picture, language: str) -> dict | None:
    """A slide picture with no words of its own: read locally when the result can be trusted."""
    got, score = ocr(picture, language)
    conf = round(score * min(1.0, len(got.strip()) / 100), 3)
    return {"text": got.strip(), "confidence": conf} if conf >= _float("OCR_MIN", 0.80) else None
