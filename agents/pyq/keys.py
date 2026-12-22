"""Answer keys from PDF text; an unreadable answer row stops the run. GATE and JEE 2025 have never been run on a real key."""
import re
from collections import Counter

from . import PyqError

SUBJECTS = r"\(\s*(Mathematics|Physics|Chemistry)\s*\)"
SITTING = r"Exam Date\s*:\s*([\d.]+)\s+Exam Shift\s*:\s*Shift-(I+)"


def _block_sizes(rows, key, size):
    counts = Counter(tuple(r[k] for k in key) for r in rows)
    wrong = {k: n for k, n in counts.items() if n != size}
    if wrong or not rows:
        raise PyqError(f"blocks of {size} answers expected, found {wrong or 'none'}")
    return rows


def gate(text):
    """Q.No., Session, Q.Type, Section, Key/Range, Marks."""
    rows = []
    for line in filter(None, map(str.strip, text.splitlines())):
        if not re.match(r"\d+\s", line):
            continue
        m = re.fullmatch(r"(\d+)\s+(\S+)\s+(MCQ|MSQ|NAT)\s+(\S+)\s+(.+?)\s+([12])", line)
        if not m:
            raise PyqError(f"GATE key row not understood: {line!r}")
        number, session, kind, section, answer, marks = m.groups()
        row = {"number": int(number), "session": session, "type": kind, "section": section, "marks": int(marks), "dropped": answer == "MTA", "answer": None}
        if row["dropped"]:
            pass  # marks to all
        elif kind == "NAT":
            row["answer"] = []
            for part in re.split(r"\s+(?:OR|or)\s+", answer):
                r = re.fullmatch(r"(-?\d*\.?\d+)\s*(?:to|:)\s*(-?\d*\.?\d+)", part)
                if not r or float(r[1]) > float(r[2]):
                    raise PyqError(f"GATE key range not understood: {line!r}")
                row["answer"].append([float(r[1]), float(r[2])])
        else:
            row["answer"] = re.split(r"\s*(?:;|,|\bOR\b|\bor\b)\s*", answer)
            if any(a not in ("A", "B", "C", "D") for a in row["answer"]):
                raise PyqError(f"GATE key options not understood: {line!r}")
        rows.append(row)
    numbers = [r["number"] for r in rows]
    if not rows or len(set(numbers)) != len(numbers):
        raise PyqError("GATE key is empty or repeats a question number")
    return rows


def jee2026(text):
    """Blocks per date, shift and subject: question ID, answer, international question ID."""
    rows, date, shift, subject, position = [], None, None, None, 0
    for line in map(str.strip, text.splitlines()):
        if m := re.search(SITTING, line):
            date, shift = m[1], len(m[2])
        elif m := re.fullmatch(SUBJECTS, line):
            subject, position = m[1], 0
        elif m := re.fullmatch(r"(\d{9,10})\s+(Drop|-?[\d.]+(?:\s*,\s*-?[\d.]+)*)\s+(\d{9,10})", line):
            if not (date and subject):
                raise PyqError(f"JEE answer before its date or subject: {line!r}")
            position += 1
            dropped = m[2] == "Drop"
            answers = [] if dropped else [a.strip() for a in m[2].split(",")]
            if position <= 20 and any(a not in ("1", "2", "3", "4") for a in answers):
                raise PyqError(f"JEE multiple-choice answer is not 1 to 4: {line!r}")
            if position > 20:
                answers = [float(a) for a in answers]  # "09" is 9
            rows.append({"date": date, "shift": shift, "subject": subject, "position": position, "type": "MCQ" if position <= 20 else "NAT", "question_id": m[1], "international_id": m[3], "answer": answers, "dropped": dropped})
        elif re.match(r"\d{9,10}\b", line):
            raise PyqError(f"JEE 2026 row not understood: {line!r}")
    return _block_sizes(rows, ("date", "shift", "subject"), 25)


def jee2025(text):
    """Question ID then the right option ID (a value for the last five). IDs have 9 or 10 digits, so type is by position in the block."""
    rows, date, shift, subject, region, position = [], None, None, None, "india", 0
    for line in map(str.strip, text.splitlines()):
        if m := re.search(SITTING, line):
            date, shift, region = m[1], len(m[2]), "india"
        elif re.search(r"outside[ -]india", line, re.I):
            region, position = "outside_india", 0
        elif m := re.fullmatch(SUBJECTS, line):
            subject, position = m[1], 0
        elif m := re.match(r"(\d{9,10})\s+(Drop|-?[\d.]+(?:\s*(?:,|&|or)\s*-?[\d.]+)*)(.*)$", line):
            position += 1
            dropped, note = m[2] == "Drop", m[3].strip()
            if note and not re.match(r"\(?\s*for\b", note, re.I):
                raise PyqError(f"JEE 2025 text after the answer not understood: {line!r}")
            answers = [] if dropped else re.split(r"\s*(?:,|&|or)\s*", m[2])
            if position <= 20 and any(not re.fullmatch(r"\d{9,10}", a) for a in answers):
                raise PyqError(f"JEE 2025 multiple-choice answer is not an option ID: {line!r}")
            if position > 20:
                answers = [float(a) for a in answers]
            rows.append({"date": date, "shift": shift, "region": region, "subject": subject, "position": position,
                         "type": "MCQ" if position <= 20 else "NAT", "question_id": m[1], "answer": answers, "dropped": dropped, "note": note})
        elif re.match(r"\d{9,10}\b", line):
            raise PyqError(f"JEE 2025 row not understood: {line!r}")
    return _block_sizes(rows, ("date", "shift", "region", "subject"), 25)


def neet2026(text):
    """Four booklet codes of 180 answers each, in columns of question number and answer."""
    codes, code = {}, None
    for line in map(str.strip, text.splitlines()):
        if m := re.search(r"Booklet Code\s*:\s*(\w+)", line):
            code = m[1]
        elif code and re.match(r"\d+\s+(?:Drop|[1-4])\b", line):
            pairs = re.findall(r"(\d+)\s+(Drop|[1-4](?:\s*,\s*[1-4])*)(?=\s|$)", line)
            if " ".join(f"{n} {a}" for n, a in pairs) != " ".join(line.split()):
                raise PyqError(f"NEET row not understood: {line!r}")
            for n, a in pairs:
                if int(n) in codes.setdefault(code, {}):
                    raise PyqError(f"NEET code {code} repeats question {n}")
                codes[code][int(n)] = [] if a == "Drop" else [int(x) for x in a.split(",")]
    if len(codes) != 4 or any(sorted(c) != list(range(1, 181)) for c in codes.values()):
        raise PyqError(f"four booklet codes of 180 expected, found { {k: len(v) for k, v in codes.items()} }")
    return [{"code": k, "number": n, "answer": c[n], "dropped": not c[n]} for k, c in codes.items() for n in sorted(c)]


READERS = {"gate": gate, "jee2025": jee2025, "jee2026": jee2026, "neet2026": neet2026}
