"""Files flashcards under syllabus units on this machine: multilingual sentence vectors, no call to Gemini.

Each unit is known by its title, its topic lines and the single phrases in them. A card takes the unit it is nearest to, and only when that
unit leads the next one clearly; every other card is left for the model (service.py). The model file is fetched once, on first use.
The figures behind MARGIN and FLOOR come from tests/fixtures/measure_tagging.py and are in docs/BACKEND.md.

Settings (environment):
  LOCAL_TAGGER          "off" sends every card to Gemini, as before
  LOCAL_TAGGER_SECONDS  how long a request waits for the local answer, the first download included (default 45)
"""
import asyncio, hashlib, json, os, re, sys, time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor

REPO, REVISION = "intfloat/multilingual-e5-small", "614241f622f53c4eeff9890bdc4f31cfecc418b3"   # MIT
MODEL_FILE, TOKENISER_FILE = "onnx/model_qint8_avx512_vnni.onnx", "onnx/tokenizer.json"        # 8-bit weights; runs on any CPU
MARGIN = 0.01    # the lead the best unit needs over the second
FLOOR = 0.85     # and the least likeness it needs
RETRY_AFTER = 600    # seconds before a model that could not be loaded is tried again

_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="tagger")   # one thread: the model is loaded once and used by one request at a time
_embed, _failed_at = None, None
_units: OrderedDict = OrderedDict()   # vectors of the last few syllabuses


def load():
    """The function that turns texts into unit-length vectors."""
    import numpy as np
    import onnxruntime as ort
    from huggingface_hub import hf_hub_download
    from tokenizers import Tokenizer
    model, words = (hf_hub_download(REPO, f, revision=REVISION, token=False) for f in (MODEL_FILE, TOKENISER_FILE))
    options = ort.SessionOptions()
    options.enable_cpu_mem_arena = False   # give memory back after each run
    options.intra_op_num_threads = min(4, os.cpu_count() or 1)     # more are no faster at these lengths and only take processor time
    session, tokeniser = ort.InferenceSession(model, options, providers=["CPUExecutionProvider"]), Tokenizer.from_file(words)
    tokeniser.enable_truncation(256)

    def embed(texts: list[str], prefix: str = "query: "):     # the model was trained with "query: " and, for a text to be found, "passage: "
        rows = []
        for t in texts:     # one at a time: 8-bit scores shift a little with whatever shares a batch, and a card's unit must not depend on its neighbours
            ids = np.array([tokeniser.encode(prefix + t).ids], np.int64)
            v = session.run(None, {"input_ids": ids, "attention_mask": np.ones_like(ids), "token_type_ids": np.zeros_like(ids)})[0][0].mean(0)
            rows.append(v / np.linalg.norm(v))
        return np.stack(rows)

    def count(text: str) -> int:
        """Every token of a passage, those beyond the limit included."""
        out = tokeniser.encode("passage: " + text)
        return len(out.ids) + sum(len(o.ids) for o in out.overflowing)
    embed.count = count
    return embed


def embedder():
    global _embed, _failed_at
    if _embed is None:
        if _failed_at is not None and time.monotonic() - _failed_at < RETRY_AFTER:
            raise RuntimeError("the local model could not be loaded a short while ago")
        try:
            _embed, _failed_at = load(), None
        except Exception:
            _failed_at = time.monotonic()
            raise
    return _embed


def token_count(text: str) -> int:
    return embedder().count(text)


async def in_turn(f, *args):
    """Runs one short piece of work in the model's thread. Work for a question waits only for the piece before it, not for a whole file."""
    return await asyncio.wrap_future(_pool.submit(f, *args))


def phrases(topics: list[str]) -> list[str]:
    parts = (p.strip(" .()") for t in topics for p in re.split(r"[,;:.]\s+|\s+and\s+", t))
    return list(dict.fromkeys(p for p in parts if len(p) > 3)) or topics


def unit_vectors(units: list[dict], embed):
    key = hashlib.sha256(json.dumps(units, ensure_ascii=False).encode()).hexdigest()
    if key not in _units:
        short, long = [], []     # (unit number, text)
        for i, u in enumerate(units):
            short += [(i, p) for p in phrases(u["topics"])]
            long += [(i, f"{u['title']}: {t}") for t in u["topics"]]
        _units[key] = [([i for i, _ in rows], embed([t for _, t in rows])) for rows in (short, long)]
        while len(_units) > 4:
            _units.popitem(last=False)
    _units.move_to_end(key)
    return _units[key]


def nearest(texts, owners, vectors, n, embed):
    """For each text, its likeness to the nearest entry of each unit."""
    import numpy as np
    likeness, out = embed(texts) @ vectors.T, np.full((len(texts), n), -1.0, np.float32)
    for column, i in enumerate(owners):
        out[:, i] = np.maximum(out[:, i], likeness[:, column])
    return out


def rank(units: list[dict], cards: list[dict]) -> list[dict]:
    """The best unit for each card, its likeness and its lead over the second. units: id, title and topics; cards: card, topic and q."""
    embed = embedder()
    (short_of, short), (long_of, long) = unit_vectors(units, embed)
    names, whole = [c["topic"] or c["q"] for c in cards], [f"{c['topic']}. {c['q']}" for c in cards]
    scores = (nearest(names, short_of, short, len(units), embed) + nearest(whole, long_of, long, len(units), embed)) / 2
    out = []
    for c, row in zip(cards, scores):
        first, second = row.argsort()[::-1][:2]
        out.append({"card": c["card"], "topicId": units[first]["id"], "score": float(row[first]), "lead": float(row[first] - row[second])})
    return out


def sure(r: dict) -> bool:
    return r["lead"] >= MARGIN and r["score"] >= FLOOR


async def tag(units: list[dict], cards: list[dict]) -> list[dict]:
    """The tags this machine is sure of. An empty list, never an error, when it cannot say: the model is then asked about every card."""
    if os.getenv("LOCAL_TAGGER", "").lower() == "off" or len(units) < 2 or not cards or not all(u["topics"] for u in units):
        return []
    try:
        # A download that outlasts the wait goes on in its thread, ready for a later file.
        ranked = await asyncio.wait_for(asyncio.wrap_future(_pool.submit(rank, units, cards)), float(os.getenv("LOCAL_TAGGER_SECONDS", "45")))
        return [{"card": r["card"], "topicId": r["topicId"]} for r in ranked if sure(r)]
    except asyncio.TimeoutError:
        print("The local topic tagger was not ready in time; the model is asked instead", file=sys.stderr)
    except Exception as e:
        print(f"The local topic tagger could not be used ({type(e).__name__}); the model is asked instead", file=sys.stderr)
    return []
