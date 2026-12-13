"""Makes the code-made fixtures for the reading bake-off and the cascade tests. Nothing here comes from a real person's file.

    tests/browser/.venv/bin/python tests/fixtures/make_reading.py      # writes tests/fixtures/made/ (git-ignored)

Chromium lays out the pages, so Hindi and Telugu are shaped correctly, and prints PDFs with a real text layer.
  text.pdf    6 pages with a text layer: headings, a table, two columns, formulas, Hindi, Telugu
  scan.pdf    the same 6 pages as pictures only (no text layer), 150 dpi
  mixed.pdf   text pages 1-3 and scanned pages 4-6
  ocr/*.png   one line block each in English, Hindi and Telugu, for character error rate
  truth.json  what each page and picture says, with its headings and table cells
"""
import io, json, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "made"); os.makedirs(os.path.join(OUT, "ocr"), exist_ok=True)

EN = "Entropy of an isolated system never decreases. Heat flows from a hotter body to a colder one unless work is done on the system."
HI = "किसी पृथक निकाय की एन्ट्रॉपी कभी कम नहीं होती। ऊष्मा गर्म वस्तु से ठंडी वस्तु की ओर बहती है।"
TE = "ఒక వివిక్త వ్యవస్థ యొక్క ఎంట్రోపీ ఎప్పుడూ తగ్గదు. వేడి వేడిగా ఉన్న వస్తువు నుండి చల్లని వస్తువుకు ప్రవహిస్తుంది."
TABLE = [["Process", "Heat", "Work"], ["Isothermal", "Q = W", "nRT ln(V2/V1)"], ["Adiabatic", "0", "-ΔU"], ["Isochoric", "ΔU", "0"]]
PAGES = [
    {"kind": "headings", "headings": ["Unit 3: Thermodynamics", "First law"], "body": [EN, "The first law states that the change in internal energy equals heat added minus work done by the system. " * 3]},
    {"kind": "table", "headings": ["Processes compared"], "table": TABLE, "body": ["The table compares four processes of an ideal gas."]},
    {"kind": "columns", "headings": ["Two columns"], "body": ["Left column. " + "Carnot engines set the upper bound on efficiency between two reservoirs. " * 4,
                                                            "Right column. " + "Real engines lose heat to friction and to finite-rate transfer. " * 4]},
    {"kind": "formulas", "headings": ["Formulas"], "body": ["η = 1 − T_c / T_h", "ΔS = ∫ dQ_rev / T ≥ 0", "PV^γ = constant, γ = C_p / C_v", "∑ F = m a,  √(2gh),  α + β ≤ π"]},
    {"kind": "hindi", "headings": ["ऊष्मागतिकी"], "body": [HI]},
    {"kind": "telugu", "headings": ["ఉష్ణగతికశాస్త్రం"], "body": [TE]},
]
CSS = """body{font-family:Georgia,'Kohinoor Devanagari','Kohinoor Telugu','Telugu MN',serif;margin:56px;font-size:15px;line-height:1.5}
h1{font-size:28px;margin:0 0 12px}h2{font-size:20px;margin:18px 0 8px}table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid #000;padding:6px 10px}
.cols{column-count:2;column-gap:36px}.f p{font-family:'Times New Roman',serif;font-size:20px}.page{page-break-after:always}"""

def page_html(p):
    h = "".join(f"<h{1 if i == 0 else 2}>{t}</h{1 if i == 0 else 2}>" for i, t in enumerate(p["headings"]))
    if p["kind"] == "table":
        rows = "".join("<tr>" + "".join(f"<{'th' if r == 0 else 'td'}>{c}</{'th' if r == 0 else 'td'}>" for c in row) + "</tr>" for r, row in enumerate(p["table"]))
        return h + f"<table>{rows}</table>" + "".join(f"<p>{b}</p>" for b in p["body"])
    if p["kind"] == "columns":
        return h + "<div class=cols>" + "".join(f"<p>{b}</p>" for b in p["body"]) + "</div>"
    return h + f"<div class={'f' if p['kind'] == 'formulas' else ''}>" + "".join(f"<p>{b}</p>" for b in p["body"]) + "</div>"

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 794, "height": 1123})
        doc = "<style>" + CSS + "</style>" + "".join(f"<div class=page>{page_html(p)}</div>" for p in PAGES)
        pg.set_content(doc); pg.pdf(path=os.path.join(OUT, "text.pdf"), format="A4", print_background=True)
        shots = []
        for p in PAGES:  # one picture per page, at about 150 dpi on A4
            pg.set_viewport_size({"width": 1240, "height": 1754}); pg.set_content("<style>" + CSS.replace("15px", "24px").replace("28px", "44px").replace("20px", "32px") + "</style>" + page_html(p))
            shots.append(Image.open(io.BytesIO(pg.screenshot(full_page=False))).convert("RGB"))
        shots[0].save(os.path.join(OUT, "scan.pdf"), save_all=True, append_images=shots[1:], resolution=150)
        for name, text in (("en", EN), ("hi", HI), ("te", TE)):
            pg.set_viewport_size({"width": 1400, "height": 300}); pg.set_content("<style>" + CSS + "body{font-size:30px;margin:30px}</style><p>" + text + "</p>")
            pg.screenshot(path=os.path.join(OUT, "ocr", f"{name}.png"))
        b.close()
    import pypdfium2 as pdfium
    mixed = pdfium.PdfDocument.new(); mixed.import_pages(pdfium.PdfDocument(os.path.join(OUT, "text.pdf")), [0, 1, 2]); mixed.import_pages(pdfium.PdfDocument(os.path.join(OUT, "scan.pdf")), [3, 4, 5])
    mixed.save(os.path.join(OUT, "mixed.pdf"))
    truth = {"pages": [{"n": i + 1, **p} for i, p in enumerate(PAGES)], "ocr": {"en": EN, "hi": HI, "te": TE}}
    json.dump(truth, open(os.path.join(OUT, "truth.json"), "w"), ensure_ascii=False, indent=1)
    print("written to", OUT)

if __name__ == "__main__":
    sys.exit(main())
