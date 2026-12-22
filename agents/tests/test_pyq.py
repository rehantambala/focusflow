"""Past-paper parser. The samples here are made up; tests on real files are skipped where the files are absent."""
import unittest
from collections import Counter
from pathlib import Path

from pyq import PyqError, keys, paper
from pyq.__main__ import text_of

REAL = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "real" / "pyq"
SUBJECTS = ("Mathematics", "Physics", "Chemistry")


def block(first_id, answer, numeric, tail=""):
    return "\n".join(f"{first_id + i} {answer if i < 20 else numeric}{tail}" for i in range(25))


class Keys(unittest.TestCase):
    def test_gate(self):
        rows = keys.gate("Q.No. Session Q.Type Section Key/Range Marks\n1 5 MCQ GA B 1\n2 5 MSQ CS A;C;D 2\n3 5 NAT CS -3.5 to -3.4 2\n4 5 NAT CS 7 to 7 1\n5 5 MCQ CS MTA 1")
        self.assertEqual([r["answer"] for r in rows], [["B"], ["A", "C", "D"], [[-3.5, -3.4]], [[7.0, 7.0]], None])
        for bad in ("1 5 MCQ GA E 1", "1 5 NAT CS 4 to 3 1", "1 5 XYZ CS A 1", "1 5 MCQ GA A 1\n1 5 MCQ GA A 1", ""):
            self.assertRaises(PyqError, keys.gate, bad)

    def test_jee2026(self):
        lines = block(860000000, 2, "09", " 8600000000").split("\n")
        lines[0], lines[1], lines[24] = "860000000 Drop 8600000000", "860000001 1,3 8600000000", "860000024 -2.5 8600000000"
        text = "Exam Date : 01.02.2026 Exam Shift : Shift-II\n( Physics )\n" + "\n".join(lines)
        rows = keys.jee2026(text)
        self.assertEqual((rows[0]["dropped"], rows[1]["answer"], rows[20]["answer"], rows[24]["answer"], rows[0]["shift"]), (True, ["1", "3"], [9.0], [-2.5], 2))
        self.assertRaises(PyqError, keys.jee2026, "\n".join(text.split("\n")[:-1]))  # 24 rows

    def test_jee2025(self):
        india = block(656445270, "6564451001", "12").split("\n")
        india[0], india[1] = "656445270 Drop", "656445271 6564451001, 6564451002 (for all medium & also Hindi/Gujarati)"
        text = "\n".join(["Exam Date : 22.01.2025 Exam Shift : Shift-I", "( Chemistry )", *india, "Outside India", "( Chemistry )", block(7364751000, "736475123", "0")])
        rows = keys.jee2025(text)
        self.assertEqual((len(rows), rows[1]["answer"], rows[1]["note"][:8]), (50, ["6564451001", "6564451002"], "(for all"))
        self.assertEqual((rows[20]["type"], rows[20]["answer"], rows[25]["region"], rows[25]["answer"]), ("NAT", [12.0], "outside_india", ["736475123"]))
        self.assertRaises(PyqError, keys.jee2025, text.replace("656445275 6564451001", "656445275 3"))

    def test_neet2026(self):
        def booklet(code):
            answers = {n: "Drop" if n == 26 else "2, 3" if n == 38 else "4" for n in range(1, 181)}
            return f"Test Booklet Code: {code}\n" + "\n".join(" ".join(f"{n} {answers[n]}" for n in range(i, 181, 45)) for i in range(1, 46))
        rows = keys.neet2026("\n".join(map(booklet, (1, 2, 3, 4))))
        self.assertEqual((len(rows), rows[25]["dropped"], rows[37]["answer"]), (720, True, [2, 3]))
        self.assertRaises(PyqError, keys.neet2026, "\n".join(map(booklet, (1, 2, 3))))


def page(lines, drawings=()):  # a plain string is a line with no small glyphs
    return {"width": 595, "lines": [(t, 700 - 40 * i, False) if isinstance(t, str) else (t[0], 700 - 40 * i, True) for i, t in enumerate(lines)], "drawings": list(drawings)}


OPTIONS = ("(A) one", "(B) two", "(C) three", "(D) four")
ORGANISER = "Organising Institute: IIT Nowhere Page 1 of 2"


def sample(organiser_at_top):
    first = ["Q.1 – Q.2 Carry ONE mark Each", "Q.1 A made-up question.", *OPTIONS, "Q.2 A question that runs"]
    second = ["on to the next page.", *OPTIONS, "Q.3 – Q.3 Carry TWO marks Each", "Q.3 Give a number."]
    wrap = (lambda x: [ORGANISER, *x]) if organiser_at_top else (lambda x: [*x, ORGANISER])
    return [page(wrap(first)), page([*wrap(second), "END OF QUESTION PAPER", "not a question"])]


KEY = "1 1 MCQ GA A 1\n2 1 MSQ CS A;B 1\n3 1 NAT CS 1 to 2 2"


class Paper(unittest.TestCase):
    def test_both_layouts_marks_and_page_breaks(self):
        for top in (True, False):
            got = paper.split(sample(top))
            self.assertEqual([q["header_marks"] for q in got], [1, 1, 2])
            self.assertTrue(got[1]["text"].startswith("A question that runs\non to the next page.\n(A) one"))
            self.assertNotIn("Organising", " ".join(q["text"] for q in got))
            self.assertEqual([q["reasons"] for q in got], [[], [], []])

    def test_what_cannot_be_trusted_needs_review(self):
        figure, bar, rule, frame = (True, (130, 600, 300, 650)), (False, (130, 500, 150, 501)), (False, (115, 640, 523, 641)), (True, (72, 0, 523, 60))
        first = page(["Q.1 – Q.3 Carry ONE mark Each", "Q.1 See it.", ("x2",), "Q.2 Pick.", "(A)", "(B)", "Q.3 Fine \ufffd"], [rule, frame])
        first["drawings"].append(bar)  # beside Q.2's options
        got = paper.split([first, page([], [frame]), page([], [frame]), page([], [frame, figure])])
        self.assertEqual(got[0]["reasons"], ["superscript_or_subscript"])
        self.assertEqual(got[1]["reasons"], ["figure_or_drawing", "empty_option"])
        self.assertIn("unreadable_glyph", got[2]["reasons"])

    def test_join_takes_type_and_marks_from_the_key(self):
        got = paper.join(paper.split(sample(True)), keys.gate(KEY), (1, 1, 1, 4))
        self.assertEqual([(r["type"], r["marks"], r["needs_review"]) for r in got], [("MCQ", 1, False), ("MSQ", 1, False), ("NAT", 2, False)])
        changed = paper.join(paper.split(sample(True)), keys.gate(KEY.replace("to 2 2", "to 2 1")))
        self.assertEqual(changed[2]["reasons"], ["marks_differ_from_header"])

    def test_join_fails_loudly(self):
        questions = paper.split(sample(True))
        with self.assertRaisesRegex(PyqError, r"actual \(1, 1, 1, 4\)"):
            paper.join(questions, keys.gate(KEY), (30, 13, 22, 100))
        self.assertRaisesRegex(PyqError, "only in paper", paper.join, questions, keys.gate(KEY)[:2])


@unittest.skipUnless((REAL / "CS1.pdf").exists(), "real files absent")
class RealFiles(unittest.TestCase):
    def test_paper_and_keys(self):
        got = paper.split(paper.read_pages(REAL / "CS1.pdf"))
        self.assertEqual((len(got), Counter(q["header_marks"] for q in got)), (65, {1: 30, 2: 35}))
        rows = keys.jee2026(text_of(REAL / "20260216459398513.pdf"))
        self.assertEqual((len(rows), {r["subject"] for r in rows}), (750, set(SUBJECTS)))
        self.assertEqual(len(keys.neet2026(text_of(REAL / "20260716131467523.pdf"))), 720)
