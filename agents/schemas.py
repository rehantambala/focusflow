"""The shape each agent's answer must take, and the most it may write. Gemini enforces both.
The output caps include the model's own thinking, so they are set well above the size of an answer."""

CAPS = {"summariser": 8192, "quiz": 12288, "note": 2048, "tagger": 6144, "reading": 32768, "digest": 16384}
TEXT, WHOLE, NUMBER, TRUTH = {"type": "STRING"}, {"type": "INTEGER"}, {"type": "NUMBER"}, {"type": "BOOLEAN"}


def _list(items):
    return {"type": "ARRAY", "items": items}


def _object(**fields):
    return {"type": "OBJECT", "properties": fields, "required": list(fields)}


SUMMARY = _object(summary=TEXT, outline=_list(_object(heading=TEXT, points=_list(TEXT))))
QUIZ = _object(
    cards=_list(_object(topic=TEXT, q=TEXT, a=TEXT, page=WHOLE, quote=TEXT)),
    mcqs=_list(_object(topic=TEXT, q=TEXT, options=_list(TEXT), answer=WHOLE, explanation=TEXT, approaches=_list(_object(label=TEXT, summary=TEXT, correct=TRUTH)), page=WHOLE, quote=TEXT)))
NOTE = _object(note=TEXT)
PAGES = _object(pages=_list(_object(page=WHOLE, text=TEXT)))        # pages transcribed by the model
DIGEST = _object(chunks=_list(_object(id=WHOLE, notes=TEXT)))        # notes on each part of a long file
TAGS = _object(tags=_list(_object(card=WHOLE, topicId=TEXT)))
