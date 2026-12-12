"""Lecture files built by code for the tests: nothing here comes from a real person or a real course."""
import io, zipfile


def text_pdf(pages: list[str], padding: int = 0) -> bytes:
    """A PDF with a real text layer, one string per page (ASCII, broken into lines)."""
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", None, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for text in pages:
        words, lines = text.split(), [""]
        for w in words:
            if len(lines[-1]) + len(w) > 80:
                lines.append("")
            lines[-1] += w + " "
        body = ("BT /F1 10 Tf 40 800 Td 12 TL " + " ".join("(%s) '" % l.replace("\\", "").replace("(", "").replace(")", "") for l in lines) + " ET").encode()
        kids.append(len(objects) + 1)
        objects.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>" % (len(objects) + 2))
        objects.append(b"<< /Length %d >>\nstream\n" % len(body) + body + b"\nendstream")
    if padding:      # an unused stream, to make a file of a chosen size
        objects.append(b"<< /Length %d >>\nstream\n" % padding + bytes(padding) + b"\nendstream")
    objects[1] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids))
    out, offsets = io.BytesIO(), []
    out.write(b"%PDF-1.4\n")
    for i, obj in enumerate(objects, 1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % i + obj + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets))
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % (len(objects) + 1, xref))
    return out.getvalue()


def picture(lines: list[str]):
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("L", (1240, 1754), 255)
    draw, font = ImageDraw.Draw(img), ImageFont.load_default(size=40)
    for i, line in enumerate(lines):
        draw.text((80, 120 + i * 80), line, fill=0, font=font)
    return img


def image_pdf(pages: list[list[str]]) -> bytes:
    """A PDF whose pages are pictures of text, like a scan: no text layer."""
    images, out = [picture(p) for p in pages], io.BytesIO()
    images[0].save(out, "PDF", save_all=True, append_images=images[1:])
    return out.getvalue()


def docx(paragraphs: list[tuple[str, str]]) -> bytes:
    """paragraphs: (style, text), where style is "" or "Heading1"."""
    w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    body = "".join(f"<w:p>{f'<w:pPr><w:pStyle w:val=\"{s}\"/></w:pPr>' if s else ''}<w:r><w:t>{t}</w:t></w:r></w:p>" for s, t in paragraphs)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/styles.xml", f'<?xml version="1.0"?><w:styles {w}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>')
        z.writestr("word/document.xml", f'<?xml version="1.0"?><w:document {w}><w:body>{body}</w:body></w:document>')
    return out.getvalue()


def pptx(slides: list[str]) -> bytes:
    from pptx import Presentation
    deck, out = Presentation(), io.BytesIO()
    for text in slides:
        slide = deck.slides.add_slide(deck.slide_layouts[1])
        slide.shapes.title.text, slide.placeholders[1].text = text.split(":", 1)
    deck.save(out)
    return out.getvalue()


def zip_bomb(megabytes: int = 210) -> bytes:
    """A small .docx that unzips far beyond the limit."""
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", "<x/>")
        with z.open("word/media/blank.bin", "w", force_zip64=True) as f:
            for _ in range(megabytes):
                f.write(bytes(1024 * 1024))
    return out.getvalue()
