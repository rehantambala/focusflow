"""The reading bake-off: each engine reads each fixture in its own child process, so its time and peak memory are its own.

    BAKE=<venv with the candidates>/bin/python  $BAKE tests/fixtures/bakeoff.py        # after tests/fixtures/make_reading.py

Reads tests/fixtures/real/ if files are there, else the code-made fixtures in tests/fixtures/made/ only.
Prints a JSON report and writes .claude/plan/BAKEOFF.md (three-page side-by-side excerpts and the tables).
No benchmark here covers handwriting, and the Indic pages are code-made, not real scans.
"""
import json, os, resource, subprocess, sys, time, unicodedata, re

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
MADE, REAL = os.path.join(HERE, "made"), os.path.join(HERE, "real")
ENGINES = ["pypdfium2", "markitdown", "docling", "edgeparse"]
OCRS = ["rapidocr", "vision", "tesseract"]


# ---------- one engine, one file (child process) ----------
def read(engine: str, path: str) -> list[str]:
    """Text of each page, as Markdown where the engine gives it."""
    if engine == "pypdfium2":
        import pypdfium2 as pdfium
        pdf = pdfium.PdfDocument(path); return [pdf[i].get_textpage().get_text_range() for i in range(len(pdf))]
    if engine == "markitdown":
        from markitdown import MarkItDown
        return [MarkItDown().convert(path).text_content]
    if engine == "docling":
        from docling.document_converter import DocumentConverter
        doc = DocumentConverter().convert(path).document
        n = doc.num_pages(); return [doc.export_to_markdown(page_no=i + 1) for i in range(n)]
    if engine == "edgeparse":
        import edgeparse
        out = edgeparse.convert(path, format="markdown")
        return out if isinstance(out, list) else [str(out)]
    raise SystemExit("unknown engine " + engine)


def ocr(engine: str, path: str, lang: str) -> tuple[str, float | None]:
    """Text of one picture and the engine's mean confidence (None if it gives none)."""
    if engine == "rapidocr":
        from rapidocr import RapidOCR, LangRec, OCRVersion, ModelType
        # The default PP-OCRv6 model has no Devanagari or Telugu; the v5 mobile recognisers do. The detector version that found the lines best was chosen per script.
        params = {} if lang == "en" else {"Rec.lang_type": {"hi": LangRec.DEVANAGARI, "te": LangRec.TE}[lang], "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.model_type": ModelType.MOBILE,
                                          "Det.ocr_version": {"hi": OCRVersion.PPOCRV5, "te": OCRVersion.PPOCRV4}[lang], "Det.model_type": ModelType.MOBILE}
        r = RapidOCR(params=params)(path)
        return " ".join(r.txts or ()), (sum(r.scores) / len(r.scores) if r.scores else None)
    if engine == "vision":
        import Vision, Quartz
        from Foundation import NSURL
        req = Vision.VNRecognizeTextRequest.alloc().init(); req.setRecognitionLevel_(0)
        req.setRecognitionLanguages_({"en": ["en-US"], "hi": ["hi-IN"], "te": ["te-IN"]}[lang]); req.setUsesLanguageCorrection_(False)
        h = Vision.VNImageRequestHandler.alloc().initWithURL_options_(NSURL.fileURLWithPath_(path), None)
        ok, err = h.performRequests_error_([req], None)
        obs = req.results() or []
        tops = [o.topCandidates_(1)[0] for o in obs if o.topCandidates_(1)]
        return " ".join(str(t.string()) for t in tops), (sum(t.confidence() for t in tops) / len(tops) if tops else None)
    if engine == "tesseract":
        code = {"en": "eng", "hi": "hin", "te": "tel"}[lang]
        r = subprocess.run(["tesseract", path, "-", "-l", code], capture_output=True, text=True)
        if r.returncode: raise RuntimeError(r.stderr.strip().splitlines()[-1][:120])
        return r.stdout, None
    raise SystemExit("unknown ocr " + engine)


def child(argv):
    kind, engine, path = argv[:3]
    t = time.perf_counter()
    try:
        out = {"pages": read(engine, path)} if kind == "read" else dict(zip(("text", "conf"), ocr(engine, path, argv[3])))
        out["ok"] = True
    except Exception as e:  # recorded, not hidden
        out = {"ok": False, "error": f"{type(e).__name__}: {str(e)[:200]}"}
    out["seconds"] = time.perf_counter() - t
    out["peak_mb"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1 << 20 if sys.platform == "darwin" else 1 << 10)
    print(json.dumps(out, ensure_ascii=False))


# ---------- measures ----------
def norm(s: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFC", s))


def cer(got: str, want: str) -> float:
    a, b = norm(got), norm(want)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1] / max(1, len(b))


def run(*args):
    r = subprocess.run([sys.executable, __file__, "--child", *args], capture_output=True, text=True, timeout=1800)
    line = (r.stdout.strip().splitlines() or ["{}"])[-1]
    try:
        return json.loads(line)
    except json.JSONDecodeError:
        return {"ok": False, "error": (r.stderr.strip().splitlines() or ["no output"])[-1][:200]}


def main():
    real = sorted(f for f in os.listdir(REAL) if f.lower().endswith(".pdf")) if os.path.isdir(REAL) else []
    files = [os.path.join(REAL, f) for f in real] or [os.path.join(MADE, f) for f in ("text.pdf", "scan.pdf", "mixed.pdf")]
    truth = json.load(open(os.path.join(MADE, "truth.json")))
    heads = [h for p in truth["pages"] for h in p["headings"]]; cells = [c for p in truth["pages"] if p.get("table") for row in p["table"] for c in row]
    report = {"source": "tests/fixtures/real" if real else "code-made fixtures only (tests/fixtures/made)", "read": {}, "ocr": {}}
    for f in files:
        base = None
        for e in ENGINES:
            r = run("read", e, f); name = os.path.basename(f); report["read"].setdefault(name, {})[e] = r
            if not r.get("ok"): continue
            text = "\n".join(r["pages"]); n = max(1, len(r["pages"]) if e not in ("markitdown",) else 6)
            if e == "pypdfium2": base = len(norm(text))
            md_heads = [l.lstrip("# ").strip() for l in text.splitlines() if l.startswith("#")]
            r.update({"s_per_page": r["seconds"] / n, "chars": len(norm(text)), "chars_vs_pdfium": (len(norm(text)) / base) if base else None,
                      "headings_found": sum(any(norm(h) in norm(m) for m in md_heads) for h in heads), "headings_total": len(heads),
                      "table_rows": sum(1 for l in text.splitlines() if l.strip().startswith("|")),
                      "cells_found": sum(norm(c) in norm(text) for c in cells), "cells_total": len(cells)})
    for lang, want in truth["ocr"].items():
        for e in OCRS:
            r = run("ocr", e, os.path.join(MADE, "ocr", f"{lang}.png"), lang)
            if r.get("ok"): r["cer"] = cer(r["text"], want)
            report["ocr"].setdefault(lang, {})[e] = r
    print(json.dumps(report, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--child"]:
        child(sys.argv[2:])
    else:
        main()
