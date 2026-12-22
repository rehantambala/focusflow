"""Dry run: records are printed as JSON and nothing is stored.

    python -m pyq key {gate,jee2025,jee2026,neet2026} KEY.pdf
    python -m pyq gate PAPER.pdf KEY.pdf [--paper CS1-2025]"""
import argparse
import json
import sys

import pypdfium2 as pdfium

from . import PyqError, keys, paper

EXPECTED = {"CS1-2025": (30, 13, 22, 100)}  # MCQ, MSQ, NAT, marks


def text_of(path):
    with pdfium.PdfDocument(path) as document:
        return "\n".join(page.get_textpage().get_text_range() for page in document)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="pyq")
    commands = parser.add_subparsers(dest="command", required=True)
    key = commands.add_parser("key")
    key.add_argument("reader", choices=keys.READERS)
    key.add_argument("file")
    gate = commands.add_parser("gate")
    gate.add_argument("paper_file")
    gate.add_argument("key_file")
    gate.add_argument("--paper", choices=EXPECTED)
    a = parser.parse_args(argv)
    try:
        if a.command == "key":
            records = keys.READERS[a.reader](text_of(a.file))
        else:
            records = paper.join(paper.split(paper.read_pages(a.paper_file)), keys.gate(text_of(a.key_file)), EXPECTED.get(a.paper))
    except (PyqError, OSError, pdfium.PdfiumError) as error:
        print(f"pyq: {error}", file=sys.stderr)
        return 1
    json.dump(records, sys.stdout, ensure_ascii=False, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
