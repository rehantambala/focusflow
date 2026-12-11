"""A stand-in for generativelanguage.googleapis.com used only for plumbing tests. It returns well-formed JSON chosen from the prompt; it is not a model.
It records whether a key header arrived, but never what the key was."""
import json, re, datetime
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
app = FastAPI(); LOG = []

def text_of(c):
    if isinstance(c, str): return c
    return " ".join(b.get("text", "") for b in c if isinstance(b, dict))

def reply(system, msgs):
    allt = (system or "") + " " + " ".join(text_of(m["content"]) for m in msgs)
    if "key points and a hierarchical outline" in allt or "Return JSON: {\"summary\"" in allt:
        return json.dumps({"summary": "Entropy, enthalpy and free energy decide whether a reaction proceeds.",
          "outline": [{"heading": "Thermodynamics", "points": ["Enthalpy measures heat at constant pressure", "Entropy measures dispersal of energy"]},
                      {"heading": "Equilibrium", "points": ["K relates to the standard Gibbs energy", "Le Chatelier's principle predicts shifts"]}]})
    if "return JSON: {\"cards\"" in allt or "12 cards and 6 questions" in allt:
        topics = ["Thermodynamics", "Equilibrium", "Kinetics"]
        cards = [{"topic": topics[i % 3], "q": f"Question {i+1} about {topics[i%3]}?", "a": f"Answer {i+1}."} for i in range(12)]
        mcqs = [{"topic": topics[i % 3], "q": f"Which statement about {topics[i%3]} is correct ({i+1})?", "options": ["A", "B", "C", "D"], "answer": i % 4,
                 "explanation": "Because the relation follows from the definition.",
                 "approaches": [{"label": "Use the definition", "summary": "Start from the defining equation.", "correct": True},
                                {"label": "Guess from units", "summary": "Match units only.", "correct": False}]} for i in range(6)]
        return json.dumps({"cards": cards, "mcqs": mcqs})
    if "Rank the weak topics" in allt and "Reply with JSON only" not in allt:
        return "Thermodynamics is weakest at 0.40 accuracy with two confident errors, which points to a misconception."
    if "Reply with JSON only" in allt or "rebuild the timetable" in allt:
        m = re.search(r"from (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)", allt)
        a = datetime.date.fromisoformat(m.group(1)); b = datetime.date.fromisoformat(m.group(2)); days = []; d = a
        while d <= b and len(days) < 14:
            days.append({"date": d.isoformat(), "minutes": 60, "tasks": [{"topic": "Thermodynamics", "kind": "cards", "minutes": 30, "reason": "Accuracy was 40 per cent, the lowest."}, {"topic": "Equilibrium", "kind": "test", "minutes": 30, "reason": "A mixed check after the weak topic."}]}); d += datetime.timedelta(days=1)
        return json.dumps({"weakTopics": [{"topic": "Thermodynamics", "accuracy": 0.4}], "days": days})
    return "OK"


def parts(body):
    sysp = " ".join(p.get("text", "") for p in (body.get("systemInstruction") or body.get("system_instruction") or {}).get("parts", []))
    msgs = [{"content": " ".join(p.get("text", "") for p in c.get("parts", []))} for c in body.get("contents", [])]
    return sysp, msgs

@app.get("/calls")
def calls(): return LOG

@app.post("/v1beta/models/{model}:generateContent")
@app.post("/v1/models/{model}:generateContent")
async def generate(model: str, r: Request):
    b = await r.json(); sysp, msgs = parts(b); out = reply(sysp, msgs)
    LOG.append({"model": model, "key_header": bool(r.headers.get("x-goog-api-key")), "chars": len(out)})
    return JSONResponse({"candidates": [{"content": {"role": "model", "parts": [{"text": out}]}, "finishReason": "STOP", "index": 0}],
                         "usageMetadata": {"promptTokenCount": 50, "candidatesTokenCount": 80, "totalTokenCount": 130}, "modelVersion": model})
