"""The agents service with a stand-in for generation: search, passages and vectors are the real ones. No key is read and Gemini is never called.
    HF_HUB_OFFLINE=1 AGENTS_TOKEN=... NOTES_INDEX_DIR=... python stand_in_agents.py <agents folder> <port>"""
import os, sys
os.environ["GEMINI_API_KEY"] = "stand-in"; os.environ["HF_HUB_OFFLINE"] = "1"
sys.path.insert(0, sys.argv[1]); os.chdir(sys.argv[1])
import json, re
import service
from types import SimpleNamespace
async def nothing(): pass
service.check_model = nothing
async def create(self, messages, **kw):
    prompt = str(messages[-1].content); m = re.search(r"\[Passage 1\]\n(.{12,150})", prompt)
    return SimpleNamespace(content=json.dumps({"found": True, "answer": "Stand-in.", "quotes": [{"passage": 1, "quote": m[1] if m else ""}]}))
service.GeminiClient.create = create
import uvicorn
uvicorn.run(service.app, host="127.0.0.1", port=int(sys.argv[2]), log_level="warning")
