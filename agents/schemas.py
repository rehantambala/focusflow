"""The shape each agent's answer must take, and the most it may write. Gemini enforces both.
The output caps include the model's own thinking, so they are set well above the size of an answer."""

CAPS = {"summariser": 8192, "quiz": 12288, "analyst": 4096, "planner": 16384, "note": 2048, "tagger": 6144}
TEXT, WHOLE, NUMBER, TRUTH = {"type": "STRING"}, {"type": "INTEGER"}, {"type": "NUMBER"}, {"type": "BOOLEAN"}


def _list(items):
    return {"type": "ARRAY", "items": items}


def _object(**fields):
    return {"type": "OBJECT", "properties": fields, "required": list(fields)}


SUMMARY = _object(summary=TEXT, outline=_list(_object(heading=TEXT, points=_list(TEXT))))
QUIZ = _object(
    cards=_list(_object(topic=TEXT, q=TEXT, a=TEXT)),
    mcqs=_list(_object(topic=TEXT, q=TEXT, options=_list(TEXT), answer=WHOLE, explanation=TEXT, approaches=_list(_object(label=TEXT, summary=TEXT, correct=TRUTH)))))
PLAN = _object(
    weakTopics=_list(_object(topic=TEXT, accuracy=NUMBER)),
    days=_list(_object(date=TEXT, minutes=WHOLE, tasks=_list(_object(topic=TEXT, kind={"type": "STRING", "enum": ["cards", "test", "read"]}, minutes=WHOLE, reason=TEXT)))))
NOTE = _object(note=TEXT)
TAGS = _object(tags=_list(_object(card=WHOLE, topicId=TEXT)))
