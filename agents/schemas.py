"""The shape each agent's answer must take, and the most it may write. Gemini enforces both.
The output caps include the model's own thinking, so they are set well above the size of an answer."""

CAPS = {"summariser": 8192, "quiz": 12288, "note": 2048, "tagger": 6144, "reading": 32768, "digest": 16384, "solver": 8192, "answer": 4096, "checker": 1024}
# How much the model may think at each stage (thinking_level; MINIMAL is the lowest the SDK offers, and it has no "off" for this model family).
THINKING = {"summariser": "MINIMAL", "quiz": "MINIMAL", "solver": "MINIMAL", "tagger": "MINIMAL", "reading": "MINIMAL", "answer": "MINIMAL", "checker": "MINIMAL", "note": "MINIMAL"}
TEXT, WHOLE, NUMBER, TRUTH = {"type": "STRING"}, {"type": "INTEGER"}, {"type": "NUMBER"}, {"type": "BOOLEAN"}


def _list(items):
    return {"type": "ARRAY", "items": items}


def _object(**fields):
    return {"type": "OBJECT", "properties": fields, "required": list(fields)}


SUMMARY = _object(summary=TEXT, outline=_list(_object(heading=TEXT, points=_list(TEXT))),
                  tree=_list(_object(title=TEXT, children=_list(_object(title=TEXT, children=_list(_object(title=TEXT)))))),
                  prequestions=_list(TEXT))   # the mind map (three levels), and three questions to think about before reading
QUIZ = _object(
    cards=_list(_object(topic=TEXT, q=TEXT, a=TEXT, page=WHOLE, quote=TEXT)),
    mcqs=_list(_object(type={"type": "STRING", "enum": ["mcq", "msq", "nat"]}, topic=TEXT, q=TEXT, options=_list(TEXT), answer=WHOLE, answers=_list(WHOLE), min=NUMBER, max=NUMBER, unit=TEXT,
                        explanation=TEXT, approaches=_list(_object(label=TEXT, summary=TEXT, correct=TRUTH)), page=WHOLE, quote=TEXT)))
SOLVE = _object(answers=_list(_object(id=WHOLE, options=_list(WHOLE), value=NUMBER)))   # a second model call that answers the new questions without their keys
WEAK = _object(topics=_list(_object(id=TEXT, reason=TEXT)))               # the Analyst: weak topics, by the ids it was given
ORDER = _object(order=_list(_object(id=TEXT, date=TEXT, reason=TEXT)))   # the Planner: those topics over the days it was given
PAGES = _object(pages=_list(_object(page=WHOLE, text=TEXT)))        # pages transcribed by the model
DIGEST = _object(chunks=_list(_object(id=WHOLE, notes=TEXT)))        # notes on each part of a long file
TAGS = _object(tags=_list(_object(card=WHOLE, topicId=TEXT)))
ANSWER = _object(found=TRUTH, answer=TEXT, quotes=_list(_object(passage=WHOLE, quote=TEXT)))   # an answer from a learner's own notes, with the words it rests on
VERDICT = _object(verdict=TEXT, missing=TEXT)   # a typed answer to a card: right, partly or wrong, and what it lacked
