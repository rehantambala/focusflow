"""Search over a learner's own notes: BM25 (SQLite FTS5) and sentence vectors (numpy), merged by rank. No call to Gemini.

There is one index file for each account, so that the word statistics behind BM25 come from that account's text alone. The files are a copy:
the API keeps the passages and their vectors in MongoDB and sends them again when a file is missing. See docs/RETRIEVAL-DESIGN.md.
No function here searches without a list of allowed documents, and none writes a question or a passage to the log.

Settings (environment):
  NOTES_INDEX_DIR   folder of the index files (default agents/.index)
  NOTES_MEMORY_MB   most memory for vectors kept ready (default 512)
  NOTES_CHUNK_CHARS, NOTES_CHUNK_OVERLAP   longest passage in characters (default 900), and the part of it repeated in the next (default 0)
"""
import base64, os, re, sqlite3, threading, unicodedata
from collections import OrderedDict
from contextlib import contextmanager
from pathlib import Path

import numpy as np
import tagger

SIZE = 384               # values in one vector
TOKENS = 256             # what the model reads of one text; a passage is cut so that nothing is lost
RRF = 60                 # the constant of reciprocal rank fusion
DEPTH = 50               # results taken from each search before they are merged
TOP, MOST = 8, 20        # passages returned: the default and the maximum
SHIFT = 20               # a row's number is its document's number and its place in it: number << SHIFT | place
GATHER = 0.5             # below this share of allowed rows, only those rows are copied and multiplied
STOP = frozenset("a an and are as at be by can did do does for from give given had has have how i in is it its many me much my not notes of on or our recorded "
                 "say should so state than that the their them then there these they this those to was we were what when where which who whom whose why will with would you your".split())


def number(name: str, default: float) -> float:
    try:
        return max(0.0, float(os.getenv(name, str(default))))
    except ValueError:
        return default


def folder() -> Path:
    return Path(os.getenv("NOTES_INDEX_DIR") or Path(__file__).with_name(".index"))


def file_of(account: str) -> Path:
    if not isinstance(account, str) or not re.fullmatch(r"[a-f0-9]{32}", account):
        raise ValueError("not an account key")
    return folder() / f"{account}.db"


# ---- passages

def pieces(text: str, size: int, overlap: float = 0.0) -> list[str]:
    """The text cut at paragraph, line, sentence or word ends into parts of at most `size` characters."""
    out, at, text = [], 0, text.strip()
    while at < len(text):
        end = min(len(text), at + size)
        if end < len(text):
            for gap in ("\n\n", "\n", ". ", "\u0964 ", " "):       # the danda ends a Hindi sentence
                cut = text.rfind(gap, at + size // 2, end)
                if cut > 0:
                    end = cut + len(gap)
                    break
        part = text[at:end].strip()
        if part:
            out.append(part)
        if end >= len(text):
            break
        back = end - int(size * overlap)
        if back < end:                      # start the repeated part at a word
            space = text.find(" ", back, end)
            back = space + 1 if space >= 0 else end
        at = max(at + 1, back)
    return out


def passages(pages: list[dict], size: int | None = None, overlap: float | None = None, count=None) -> list[dict]:
    """Passages of [{n, text}], each within one page so that its page is certain. count: the tokens in a text; a longer passage is halved."""
    size = int(size or number("NOTES_CHUNK_CHARS", 900) or 900)
    overlap = min(0.5, number("NOTES_CHUNK_OVERLAP", 0) if overlap is None else overlap)
    count = count or tagger.token_count
    out = []

    def add(n, text):
        if count(text) > TOKENS and len(text) > 40:
            for half in pieces(text, len(text) // 2 + 1):
                add(n, half)
        else:
            out.append({"page": n, "text": text})
    for p in pages:
        for part in pieces(str(p.get("text") or ""), size, overlap):
            add(int(p["n"]), part)
    return out


def pack(v) -> str:
    return base64.b64encode(np.asarray(v, np.float16).tobytes()).decode()


def unpack(s: str):
    v = np.frombuffer(base64.b64decode(s, validate=True), np.float16)
    if v.shape != (SIZE,) or not np.isfinite(v).all():
        raise ValueError("not a vector of this model")
    return v


# ---- the file of one account

@contextmanager
def opened(account: str, write: bool = False):
    path = file_of(account)
    if write:
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    c = sqlite3.connect(path if write else f"{path.resolve().as_uri()}?mode=ro", uri=not write, timeout=20, isolation_level=None)
    try:
        if write:
            c.execute("pragma journal_mode=wal")
            c.execute("pragma synchronous=normal")
            c.execute("pragma secure_delete=on")      # deleted text is overwritten, not only unlinked
            c.executescript("""
                create table if not exists docs(num integer primary key autoincrement, id text unique not null);
                create table if not exists vectors(row integer primary key, v blob not null);
                create table if not exists state(one integer primary key check (one = 1), version integer not null);
                insert or ignore into state values(1, 0);
                create virtual table if not exists words using fts5(text, page unindexed, tokenize = "unicode61 categories 'L* N* Co M*'");
                insert into words(words, rank) values('secure-delete', 1);""")
        yield c
    finally:
        c.close()


def _drop(c, doc: str) -> None:
    row = c.execute("select num from docs where id = ?", (doc,)).fetchone()
    if row:
        low, high = row[0] << SHIFT, (row[0] + 1) << SHIFT
        c.execute("delete from words where rowid >= ? and rowid < ?", (low, high))
        c.execute("delete from vectors where row >= ? and row < ?", (low, high))
        c.execute("delete from docs where num = ?", row)


@contextmanager
def _changing(c):
    c.execute("begin immediate")
    try:
        yield
        c.execute("update state set version = version + 1")
        c.execute("commit")
    except BaseException:
        c.execute("rollback")
        raise


def put(account: str, doc: str, rows: list[dict]) -> int:
    """Replaces one document's passages: {page, text, vector}. A search sees all of the old ones or all of the new ones."""
    ready = [(int(r["page"]), str(r["text"]), unpack(r["vector"]).tobytes()) for r in rows]
    if len(ready) >= 1 << SHIFT:
        raise ValueError("too many passages")
    with opened(account, write=True) as c, _changing(c):
        _drop(c, doc)
        num = c.execute("insert into docs(id) values(?)", (doc,)).lastrowid
        c.executemany("insert into words(rowid, text, page) values(?, ?, ?)", ((num << SHIFT | i, t, p) for i, (p, t, _) in enumerate(ready)))
        c.executemany("insert into vectors values(?, ?)", ((num << SHIFT | i, v) for i, (_, _, v) in enumerate(ready)))
    return len(ready)


def remove(account: str, doc: str) -> None:
    if file_of(account).exists():
        with opened(account, write=True) as c:
            with _changing(c):
                _drop(c, doc)
            c.execute("pragma wal_checkpoint(truncate)")     # so that the log keeps no copy either


def remove_account(account: str) -> None:
    path = file_of(account)
    READY.forget(account)
    for end in ("", "-wal", "-shm"):
        Path(f"{path}{end}").unlink(missing_ok=True)


# ---- vectors kept ready

class Ready:
    """The vectors of the accounts that asked last, within a limit on memory. An entry is used only for the version of the file it was read from."""

    def __init__(self):
        self.held, self.lock = OrderedDict(), threading.Lock()

    def get(self, account: str, c):
        version = (os.stat(file_of(account)).st_ino, c.execute("select version from state").fetchone()[0])
        with self.lock:
            entry = self.held.get(account)
            if entry and entry[0] == version:
                self.held.move_to_end(account)
                return entry[1], entry[2]
        rows, blobs = [], []
        for row, v in c.execute("select row, v from vectors order by row"):
            rows.append(row)
            blobs.append(v)
        x = np.frombuffer(b"".join(blobs), np.float16).reshape(-1, SIZE).astype(np.float32)
        rows = np.array(rows, np.int64)
        with self.lock:
            self.held[account] = (version, rows, x)
            self.held.move_to_end(account)
            most = number("NOTES_MEMORY_MB", 512) * 2**20
            while len(self.held) > 1 and sum(e[2].nbytes for e in self.held.values()) > most:
                self.held.popitem(last=False)
        return rows, x

    def forget(self, account: str) -> None:
        with self.lock:
            self.held.pop(account, None)


READY = Ready()


# ---- search

def words_of(question: str) -> list[str]:
    """The question's words as FTS5 cuts them, without the commonest, each once."""
    cut = "".join(ch if unicodedata.category(ch)[0] in "LNM" else " " for ch in question.lower())
    return [w for w in dict.fromkeys(cut.split()) if w not in STOP][:64]


def by_words(c, question: str, nums: list[int]) -> list[int]:
    words = words_of(question)
    if not words:
        return []
    # "+rowid" keeps SQLite from looking the match up again for every allowed row, which is hundreds of times slower (docs/RETRIEVAL-DESIGN.md, B3).
    marks = ",".join("?" * len(nums))
    return [r[0] for r in c.execute(f"select rowid from words where words match ? and (+rowid >> {SHIFT}) in ({marks}) order by bm25(words), rowid limit {DEPTH}",
                                    (" OR ".join(f'"{w}"' for w in words), *nums))]


def by_meaning(rows, x, vector, nums: list[int]) -> list[int]:
    if not len(rows):
        return []
    inside = np.isin(rows >> SHIFT, nums)
    if inside.mean() < GATHER:
        rows = rows[inside]
        score = x[inside] @ vector
    else:
        score = x @ vector
        score[~inside] = -np.inf
    k = min(DEPTH, int(inside.sum()))
    if not k:
        return []
    best = np.argpartition(score, -k)[-k:]
    return [int(r) for r in rows[best[np.lexsort((rows[best], -score[best]))]]]


def fuse(*lists: list[int]) -> list[tuple[int, float]]:
    score: dict[int, float] = {}
    for found in lists:
        for rank, row in enumerate(found, 1):
            score[row] = score.get(row, 0.0) + 1 / (RRF + rank)
    return sorted(score.items(), key=lambda x: (-x[1], x[0]))


def search(account: str, question: str, allowed: list[str], *, vector, top: int = TOP, use=("words", "meaning")) -> dict:
    """The best passages of the allowed documents, and only of those: the list is applied before anything is ranked.
    allowed has no default. An empty list finds nothing and opens no file. missing: allowed documents that this file does not hold."""
    if not isinstance(allowed, (list, tuple, set, frozenset)) or not all(isinstance(d, str) for d in allowed):
        raise TypeError("a list of allowed documents is required")
    wanted, none = sorted(set(allowed)), {"hits": [], "searched": {"decks": 0, "passages": 0}, "missing": []}
    if not wanted:
        return none
    if not file_of(account).exists():
        return {**none, "missing": wanted}
    with opened(account) as c:
        c.execute("begin")          # one view of the file for every read below, whatever is written meanwhile
        ids = {}
        for i in range(0, len(wanted), 500):
            part = wanted[i: i + 500]
            ids.update((num, d) for num, d in c.execute(f"select num, id from docs where id in ({','.join('?' * len(part))})", part))
        missing = sorted(set(wanted) - set(ids.values()))
        if not ids:
            return {**none, "missing": missing}
        nums = sorted(ids)
        rows, x = READY.get(account, c)
        lists = [by_words(c, question, nums) if "words" in use else [], by_meaning(rows, x, np.asarray(vector, np.float32), nums) if "meaning" in use else []]
        hits = []
        for row, score in fuse(*lists)[: max(1, min(MOST, int(top)))]:
            text, page = c.execute("select text, page from words where rowid = ?", (row,)).fetchone()
            hits.append({"deck": ids[row >> SHIFT], "page": page, "text": text, "score": score})
        return {"hits": hits, "searched": {"decks": len(ids), "passages": int(np.isin(rows >> SHIFT, nums).sum())}, "missing": missing}


def made() -> str:
    """What the passages were made with. Passages made another way are not comparable and are made again (npm run reindex -- --again)."""
    return f"{tagger.REVISION[:8]}/{int(number('NOTES_CHUNK_CHARS', 900) or 900)}/{number('NOTES_CHUNK_OVERLAP', 0):g}"
