"""GATE paper to questions, joined to its key. A page: {"lines": [(text, y, small_script)], "drawings": [(is_image, box)], "width"}."""
import ctypes
import re
from collections import Counter

import pypdfium2 as pdfium
import pypdfium2.raw as raw

from . import PyqError

HEADER = re.compile(r"Q\.\s?(\d+)\s*[–-]\s*Q\.\s?(\d+)\s+Carry\s+(ONE|TWO)\s+marks?", re.I)
START = re.compile(r"Q\.\s?(\d+)(?:\s|$)")
FURNITURE = re.compile(r"Organi[sz]ing Institute|^Page \d+ of \d+$|^Computer Science and Information Technology \(CS\d?\)$", re.I)
END = re.compile(r"END OF (THE )?QUESTION PAPER", re.I)


def read_pages(path):
    """The lines and drawings of each page. Nothing is interpreted here."""
    pages, sizes = [], Counter()
    with pdfium.PdfDocument(path) as document:
        for page in document:
            text, lines, units, y, smallest = page.get_textpage(), [], [], None, 99.0
            for i in range(text.count_chars() + 1):
                code = raw.FPDFText_GetUnicode(text, i) if i < text.count_chars() else 10
                if code in (10, 13):
                    line = "".join(map(chr, units)).encode("utf-16", "surrogatepass").decode("utf-16", "replace").strip()
                    if line:
                        lines.append((line, y or 0.0, smallest))
                    units, y, smallest = [], None, 99.0
                    continue
                units.append(code)
                if code > 32:
                    matrix, x0, y0 = raw.FS_MATRIX(), ctypes.c_double(), ctypes.c_double()
                    raw.FPDFText_GetMatrix(text, i, matrix)
                    raw.FPDFText_GetCharOrigin(text, i, x0, y0)
                    size = round(raw.FPDFText_GetFontSize(text, i) * abs(matrix.d), 1)
                    sizes[size] += 1
                    y, smallest = y0.value if y is None else y, min(smallest, size)
            drawings = [(o.type == raw.FPDF_PAGEOBJ_IMAGE, tuple(round(v) for v in o.get_bounds())) for o in page.get_objects(max_depth=3)
                        if o.type in (raw.FPDF_PAGEOBJ_PATH, raw.FPDF_PAGEOBJ_IMAGE, raw.FPDF_PAGEOBJ_SHADING)]
            pages.append({"lines": lines, "drawings": drawings, "width": page.get_width()})
    body = sizes.most_common(1)[0][0] if sizes else 0
    for page in pages:
        page["lines"] = [(line, y, smallest < 0.85 * body) for line, y, smallest in page["lines"]]
    return pages


def _is_rule(box, width):
    """A thin line of the table that frames the questions, as against a fraction bar or a part of a figure."""
    x0, y0, x1, y1 = box
    return min(x1 - x0, y1 - y0) <= 2 and (x1 - x0 >= 0.6 * width or x1 <= 0.21 * width or x0 >= 0.87 * width)


def split(pages):
    """Questions in reading order, each with the marks of its header. A question may run over pages."""
    seen = Counter(d for page in pages for d in set(page["drawings"]))
    repeated = max(2, len(pages) // 3)  # watermarks, logos and page frames
    items = []  # in reading order: (page, -y, kind, value)
    for number, page in enumerate(pages):
        for line, y, small in page["lines"]:
            items.append((number, -y, "line", (line, small)))
        for image, box in page["drawings"]:
            if seen[image, box] <= repeated and (image or not _is_rule(box, page["width"])):
                items.append((number, -(box[1] + box[3]) / 2, "drawing", None))
    # A question begins one line height above its number, so that a fraction on its first line stays with it.
    starts = [(p, y - 12) for p, y, kind, v in items if kind == "line" and START.match(v[0]) and not HEADER.match(v[0])]
    questions, marks, current, drawn = [], {}, None, []
    for page, y, kind, value in items:
        if kind == "drawing":
            drawn.append((page, y))
            continue
        line, small = value
        if END.search(line):
            break
        if FURNITURE.search(line):
            continue
        if header := HEADER.match(line):
            marks.update({n: 1 if header[3].upper() == "ONE" else 2 for n in range(int(header[1]), int(header[2]) + 1)})
            current = None
        elif start := START.match(line):
            current = {"number": int(start[1]), "lines": [line[start.end():].strip()], "small": small, "from": (page, y - 12)}
            questions.append(current)
        elif current:
            current["lines"].append(line)
            current["small"] = current["small"] or small
    numbers = [q["number"] for q in questions]
    if not numbers or numbers != list(range(1, len(numbers) + 1)):
        raise PyqError(f"questions are not numbered 1 to n in order: {numbers}")
    out = []
    for q in questions:
        text = "\n".join(filter(None, q["lines"]))
        end = min((s for s in starts if s > q["from"]), default=(len(pages), 0))
        options = re.split(r"(?m)^\(([A-D])\)", text)
        reasons = [name for name, found in (
            ("figure_or_drawing", any(q["from"] <= d < end for d in drawn)),
            ("superscript_or_subscript", q["small"]),
            ("unreadable_glyph", re.search(r"[\ufffd\ue000-\uf8ff\x00-\x08\x0b-\x1f]", text)),
            ("empty_option", any(not o.strip() for o in options[2::2])),
            ("no_marks_header", q["number"] not in marks)) if found]
        out.append({"number": q["number"], "header_marks": marks.get(q["number"]), "text": text, "options": options[1::2], "reasons": reasons})
    return out


def join(questions, key, expect=None):
    """One record for each question. Type, marks and answer come from the key only. expect = (MCQ, MSQ, NAT, marks)."""
    by_number = {row["number"]: row for row in key}
    have = {q["number"] for q in questions}
    if have != set(by_number):
        raise PyqError(f"paper and key differ: only in paper {sorted(have - set(by_number))}, only in key {sorted(set(by_number) - have)}")
    if expect:
        kinds = Counter(row["type"] for row in key)
        got = (kinds["MCQ"], kinds["MSQ"], kinds["NAT"], sum(row["marks"] for row in key))
        if got != tuple(expect):
            raise PyqError(f"counts do not match. MCQ, MSQ, NAT, marks expected {tuple(expect)}, actual {got}")
    records = []
    for q in questions:
        row, reasons = by_number[q["number"]], list(q["reasons"])
        if q["header_marks"] not in (None, row["marks"]):
            reasons.append("marks_differ_from_header")
        if row["type"] != "NAT" and q["options"] != ["A", "B", "C", "D"]:
            reasons.append("options_not_a_to_d")
        records.append({**{k: row[k] for k in ("number", "session", "section", "type", "marks", "answer", "dropped")},
                        "text": q["text"], "needs_review": bool(reasons), "reasons": reasons})
    return records
