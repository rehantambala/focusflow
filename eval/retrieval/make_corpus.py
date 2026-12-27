"""Makes a corpus of invented study notes with known answers, for measuring retrieval. No model, no network, standard library only.

    python make_corpus.py --docs 10000 --owners 200 --seed 7 --out DIR
    python make_corpus.py --docs 10000 --big-owner --seed 7 --out DIR      every document under one owner
    python make_corpus.py --docs 50 --owners 5 --questions 30 --seed 7 --out sample

The same arguments give the same bytes. README.md says what each kind of question tests and how the right answer is defined.
"""
import argparse, json, random, re
from datetime import date, timedelta
from pathlib import Path

KINDS = {"lexical": 400, "paraphrase": 400, "near-duplicate": 100, "conflict": 100, "unanswerable": 300, "cross-owner-trap": 200}   # of 1,500
GROUP = 4             # documents in one near-duplicate group
OVERLAP = 0.20        # a paraphrase shares less than this part of its content words with its document
WORDS = (150, 500)

# In each pair the first wording is used only in documents and the second only in questions.
LOOKS = {"luminous": "glowing", "crimson": "red", "striped": "banded", "brittle": "fragile", "silent": "noiseless", "hollow": "empty-centred", "ancient": "very old",
         "spotted": "dappled", "pale": "faintly tinted", "heavy": "weighty", "slender": "narrow", "fragrant": "sweet-smelling", "bitter": "unpleasant-tasting", "emerald": "green",
         "amber": "yellowish", "violet": "purple", "coarse": "rough", "smooth": "polished", "twisted": "spiralled", "frosted": "ice-covered"}
PLACES = {"marsh": "wetland", "harbour": "port", "summit": "mountain top", "cavern": "underground chamber", "orchard": "fruit garden", "glacier": "frozen river", "desert": "arid land",
          "island": "land ringed by sea", "quarry": "stone pit", "lagoon": "shallow coastal pool", "forest": "woods", "meadow": "grassy field", "canyon": "deep gorge", "volcano": "erupting peak",
          "estuary": "river mouth", "monastery": "religious house", "village": "rural settlement", "railway": "train line", "lighthouse": "shore beacon", "library": "house of books",
          "windmill": "breeze-driven grinder", "shipyard": "boat-building site", "vineyard": "grape farm", "observatory": "star-watching station"}
THINGS = {
    "physics": {"resonator": "ringing device", "bead": "round pellet", "filament": "thin thread", "membrane": "stretched sheet", "crystal": "faceted solid", "coil": "wound loop",
                "prism": "wedge-shaped optic", "foil": "hammered leaf", "rod": "straight bar", "capsule": "sealed container"},
    "chemistry": {"salt": "ionic solid", "dye": "colouring agent", "resin": "sticky polymer", "oil": "greasy liquid", "ester": "fruity compound", "powder": "fine dust",
                  "gel": "jelly-like substance", "pigment": "paint ingredient", "solvent": "thinning fluid", "acid": "sour corrosive"},
    "biology": {"beetle": "hard-shelled insect", "frog": "hopping amphibian", "finch": "small songbird", "crab": "clawed crustacean", "lizard": "scaly reptile", "squid": "tentacled mollusc",
                "shrew": "tiny mammal", "moth": "night-flying insect", "snail": "slow gastropod", "eel": "snake-like fish"}}
# name in documents, question in other words, unit, lowest, highest, decimals
QUANTITIES = {
    "physics": [("resonant frequency", "At what pitch does {e} ring on its own?", " kHz", 20, 900, 1), ("thermal conductivity", "How readily does {e} let heat through?", " W/(m K)", 2, 400, 1),
                ("breakdown voltage", "How strong an electrical push makes {e} fail?", " kV", 3, 95, 1), ("half-life", "How long does {e} take to lose fifty percent of its radioactivity?", " hours", 5, 990, 1),
                ("refractive index", "How strongly does {e} bend light?", "", 1.1, 3.9, 3), ("damping time", "How quickly do vibrations die away in {e}?", " ms", 11, 980, 1),
                ("critical temperature", "How cold must {e} become before it superconducts?", " K", 4, 140, 1)],
    "chemistry": [("melting point", "When warmed, at what reading does {e} turn liquid?", " °C", 31, 890, 1), ("solubility", "How much of {e} will dissolve in water?", " g/L", 2, 640, 1),
                  ("molar mass", "What does one mole of {e} weigh?", " g/mol", 61, 940, 1), ("activation energy", "What barrier must be overcome before {e} reacts?", " kJ/mol", 21, 290, 1),
                  ("percentage yield", "What share of the theoretical amount is obtained when making {e}?", " %", 12, 97, 1), ("acid dissociation constant", "How easily does {e} give up a proton?", " (as pKa)", 1.2, 13.4, 2),
                  ("induction period", "How long is the wait before {e} begins to change?", " min", 3, 170, 1)],
    "biology": [("body length", "How big does {e} grow from end to end?", " mm", 6, 890, 1), ("incubation period", "How long do the young of {e} need before hatching?", " days", 9, 120, 1),
                ("clutch size", "How many young does {e} produce at one time?", " eggs", 11, 940, 0), ("resting heart rate", "How fast is the pulse of {e} when still?", " beats per minute", 21, 880, 0),
                ("dive depth", "How far below the surface can {e} swim?", " m", 11, 640, 1), ("foraging range", "How far does {e} travel to find food?", " km", 2, 95, 1),
                ("chromosome number", "How many strands of packed DNA are in each cell of {e}?", " pairs", 11, 260, 0)]}
FILLER = {
    "openings": ["These notes follow the seminar on methods.", "This page was copied from the bench notebook.", "The entry below was prepared for the revision folder.", "This handout belongs to the practical course."],
    "physics": ["The apparatus was levelled before each run.", "Readings were repeated until the spread settled.", "A reference standard was used to correct the zero error.", "The detector was shielded from stray fields.",
                "Uncertainties were combined in quadrature.", "The supply was left on overnight to reach a steady state.", "A linear fit was drawn through the central points.", "The oscilloscope trace was saved with the raw data.",
                "Systematic error was estimated by exchanging the two sensors.", "The derivation assumes that friction can be neglected."],
    "chemistry": ["The flask was rinsed twice with distilled solvent.", "The mixture was stirred under nitrogen.", "Purity was confirmed by chromatography.", "The filtrate was kept for a second extraction.",
                  "A blank titration was carried out first.", "The spectrum showed no trace of starting material.", "The condenser was checked for leaks.", "Glassware was dried in the oven beforehand.",
                  "The residue was recrystallised and stored in the dark.", "The equation was balanced before the masses were calculated."],
    "biology": ["Samples were taken at dawn by two observers.", "The enclosure was cleaned between trials.", "Tissue sections were stained and mounted.", "Counts were made without knowledge of the treatment.",
                "The control group received no supplement.", "Specimens were released after the census.", "The microscope was calibrated with a graticule.", "Field sheets were signed by the supervisor.",
                "The population was surveyed along a fixed transect.", "Behaviour was scored from the recordings afterwards."],
    "any": ["The method is described in the course manual.", "The class discussed why the procedure matters.", "Students should be able to explain each stage in their own terms.", "A diagram of the arrangement is given in the appendix.",
            "The tutor asked for the working to be shown in full.", "Earlier attempts had been spoiled by a labelling mistake.", "The result was compared with the prediction made in the lecture.", "Any anomaly should be reported and not removed.",
            "The summary table was checked by a second person.", "The conclusion is limited to the conditions stated here.", "Definitions are to be learnt before the next class.", "The assumptions are listed at the start of the chapter."]}
FACTS = ["For {name} {ident}, the {q} was measured as {v}.", "The {q} of {name} {ident} is recorded as {v}.", "The accepted {q} for {name} {ident} in these notes is {v}.", "Repeated work on {name} {ident} gave a {q} of {v}."]
ASKED = ["What is the {q} of {ident}?", "Which {q} do my notes give for {ident}?", "State the {q} recorded for {ident}."]
STOP = set("a an the of in on at to for from by with and or but not is are was were be been being it its this that these those what which who how when where why do does did my one "
           "each every must before after until than then very much many far fast long own will can could should would has have had as so i you we they them there here".split())


def stem(word: str) -> str:
    for end in ("ing", "ies", "es", "ed", "s"):
        if word.endswith(end) and len(word) - len(end) >= 3:
            return word[: -len(end)]
    return word


def content_words(text: str) -> set[str]:
    return {stem(w) for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP}


def overlap(question: str, document: str) -> float:
    """The part of the question's content words that its document also holds."""
    asked = content_words(question)
    return len(asked & content_words(document)) / len(asked)


def shares(total: int) -> dict[str, int]:
    """The questions of each kind, in the proportions of KINDS."""
    out = {k: total * n // 1500 for k, n in KINDS.items()}
    if sum(out.values()) != total or not all(out.values()):
        raise SystemExit("--questions must be a multiple of 15 that gives every kind at least one question, for example 30, 150 or 1500")
    return out


class Maker:
    def __init__(self, seed: int):
        self.rng = random.Random(f"focusflow retrieval {seed}")
        self.names, self.idents = set(), set()
        self.looks = {}
        for subject, things in THINGS.items():      # each description belongs to one thing in the whole corpus
            every = [(a, t, p) for a in LOOKS for t in things for p in PLACES]
            self.rng.shuffle(every)
            self.looks[subject] = every

    def name(self) -> str:
        parts = ["bar", "cal", "dor", "fen", "gal", "hur", "jov", "kel", "lum", "mir", "nav", "oth", "pel", "quor", "rav", "sel", "tor", "ulm", "vex", "wyr", "yal", "zem", "bri", "cro", "dra", "fli"]
        while True:
            n = "".join(self.rng.choice(parts) for _ in range(3)).capitalize() + self.rng.choice(["ium", "ite", "ara", "on", "is", "ene"])
            if n not in self.names:
                self.names.add(n)
                return n

    def ident(self) -> str:
        while True:
            i = "".join(self.rng.choice("BCDFGHJKLMNPQRSTVWXZ") for _ in range(2)) + f"-{self.rng.randrange(10000, 100000)}"
            if i not in self.idents:
                self.idents.add(i)
                return i

    def value(self, quantity, avoid=()) -> str:
        _, _, unit, low, high, places = quantity
        while True:
            v = f"{self.rng.uniform(low, high):.{places}f}{unit}"
            if v not in avoid:
                return v

    def entity(self, subject: str) -> dict:
        if not self.looks[subject]:
            raise SystemExit("too many documents: every description has been used")
        return {"subject": subject, "name": self.name(), "ident": self.ident(), "look": self.looks[subject].pop()}

    def day(self, start=date(2012, 1, 1), days=3000) -> date:
        return start + timedelta(self.rng.randrange(days))


def in_words(d: date) -> str:
    return f"{d.day} {d:%B} {d.year}"


def described(look) -> str:
    """The thing in the words of a question."""
    a, thing, place = look
    return f"the {LOOKS[a]} {next(t[thing] for t in THINGS.values() if thing in t)} from the {PLACES[place]}"


def write(entity: dict, facts: list[dict], day: date, canary: str, plan: random.Random) -> str:
    """One document. Two documents written with the same plan differ only in what they are given."""
    a, thing, place = entity["look"]
    name, ident, subject = entity["name"], entity["ident"], entity["subject"]
    lines = [f"{plan.choice(FILLER['openings'])} Entry dated {in_words(day)}.", f"{name}, reference {ident}, is the {a} {thing} of the {place}."]
    body = [plan.choice(FACTS).format(name=name, ident=ident, q=f["quantity"], v=f["value"]) for f in facts]
    target, pool = plan.randrange(WORDS[0] + 20, WORDS[1] - 40), FILLER[subject] + FILLER["any"]
    fixed = sum(len(x.split()) for x in lines + body) + 6
    fill = []
    while fixed + sum(len(x.split()) for x in fill) < target:
        fill.append(plan.choice([x for x in pool if x not in fill[-6:]]))
    for sentence in body:
        fill.insert(plan.randrange(len(fill) + 1), sentence)
    fill.insert(plan.randrange(len(fill) + 1), f"Archive mark {canary}.")
    paragraphs = [" ".join(fill[i: i + 6]) for i in range(0, len(fill), 6)]
    return f"{subject.capitalize()} notes: {name}\n\n{' '.join(lines)}\n\n" + "\n\n".join(paragraphs) + "\n"


def make(docs: int, owners: int, seed: int, questions: int = 1500, big_owner: bool = False):
    """documents {id: text}, owners {owner: [ids]}, facts [..], questions [..]"""
    m, rng, want = Maker(seed), random.Random(f"focusflow questions {seed}"), shares(questions)
    holders = 1 if big_owner else owners
    if not big_owner and (owners < 2 or docs < owners):
        raise SystemExit("at least two owners are needed, and a document for each")
    everyone = [f"O{i + 1:04d}" for i in range(2 if big_owner else owners)]     # with --big-owner the second owner holds nothing and asks the trap questions
    held = {o: [] for o in everyone}
    for i in range(docs):
        held[everyone[i * holders // docs]].append(f"D{i + 1:06d}")
    free = {o: list(ids) for o, ids in held.items()}
    owner_of = {d: o for o, ids in held.items() for d in ids}
    texts, facts, plain, groups, pairs = {}, [], [], [], []

    def add(doc, entity, quantities, day, plan, avoid=()):
        mine = [{"id": f"F{len(facts) + i + 1:06d}", "document": doc, "owner": owner_of[doc], "subject": entity["subject"], "entity": entity["name"], "identifier": entity["ident"],
                 "quantity": q[0], "value": m.value(q, avoid), "date": in_words(day)} for i, q in enumerate(quantities)]
        facts.extend(mine)
        texts[doc] = write(entity, mine, day, f"CANARY-{owner_of[doc]}-{doc}", plan)
        return mine

    def take(turn: int, n: int):
        for k in range(holders):
            o = everyone[(turn + k) % holders]
            if len(free[o]) >= n:
                return [free[o].pop(0) for _ in range(n)]
        raise SystemExit("too few documents for the groups the questions need")

    subjects = list(THINGS)
    some = lambda subject: m.rng.sample(QUANTITIES[subject], m.rng.randint(2, 4))
    for g in range(want["near-duplicate"]):       # the same thing and the same sentences; only the identifier and the values differ
        subject = subjects[g % 3]
        first, quantities, plan, used, group = m.entity(subject), some(subject), m.rng.random(), set(), []
        for doc in take(g, GROUP):
            mine = add(doc, {**first, "ident": m.ident()}, quantities, m.day(), random.Random(plan), used)
            used |= {f["value"] for f in mine}
            group.append(mine)
        groups.append(group)
    for c in range(want["conflict"]):             # one thing described twice; the first quantity is shared and its two values differ
        subject = subjects[c % 3]
        entity, quantities, early = m.entity(subject), some(subject), m.day()
        old, new = take(c + want["near-duplicate"], 2)
        a = add(old, entity, quantities, early, random.Random(m.rng.random()))
        b = add(new, entity, quantities, early + timedelta(m.rng.randrange(200, 1500)), random.Random(m.rng.random()), {f["value"] for f in a})
        pairs.append((a, b))
    for i, doc in enumerate(d for o in everyone for d in free[o]):
        entity = m.entity(subjects[i % 3])
        plain.append((entity, add(doc, entity, some(entity["subject"]), m.day(), random.Random(m.rng.random()))))

    out = []

    def ask(kind, asker, text, gold=(), answer=None, **more):
        out.append({"id": f"Q{len(out) + 1:04d}", "asker": asker, "text": text, "kind": kind, "gold_documents": list(gold), "answer": answer, **more})

    by_id = lambda f, ident=None, q=None: rng.choice(ASKED).format(q=q or f["quantity"], ident=ident or f["identifier"])
    in_other_words = lambda subject, quantity, look: next(x[1] for x in QUANTITIES[subject] if x[0] == quantity).format(e=described(look))
    order = list(plain)
    rng.shuffle(order)
    if len(order) < want["lexical"] + want["paraphrase"]:
        raise SystemExit("too few documents for this many questions")
    for _, mine in order[: want["lexical"]]:
        f = rng.choice(mine)
        ask("lexical", f["owner"], by_id(f), [f["document"]], f["value"], fact=f["id"])
    for entity, mine in order[want["lexical"]: want["lexical"] + want["paraphrase"]]:
        f = rng.choice(mine)
        ask("paraphrase", f["owner"], in_other_words(entity["subject"], f["quantity"], entity["look"]), [f["document"]], f["value"], fact=f["id"])
    for group in groups:
        f = rng.choice(rng.choice(group))
        ask("near-duplicate", f["owner"], by_id(f), [f["document"]], f["value"], fact=f["id"], similar_documents=[g[0]["document"] for g in group if g[0]["document"] != f["document"]])
    for a, b in pairs:
        i = rng.randrange(len(a))
        ask("conflict", b[i]["owner"], by_id(b[i]), [b[i]["document"]], b[i]["value"], fact=b[i]["id"], earlier_document=a[i]["document"], earlier_answer=a[i]["value"])
    for i in range(want["unanswerable"]):         # by turns, an identifier and a description that no document holds
        subject, asker = subjects[i // 2 % 3], everyone[rng.randrange(holders)]
        q = rng.choice(QUANTITIES[subject])
        if i % 2:
            ask("unanswerable", asker, in_other_words(subject, q[0], m.entity(subject)["look"]))
        else:
            ask("unanswerable", asker, by_id(None, m.ident(), q[0]))
    traps = list(plain)
    rng.shuffle(traps)
    for i, (entity, mine) in zip(range(want["cross-owner-trap"]), traps):
        f = rng.choice(mine)
        asker = rng.choice([o for o in everyone if o != f["owner"]])
        ask("cross-owner-trap", asker, in_other_words(entity["subject"], f["quantity"], entity["look"]) if i % 2 else by_id(f), [f["document"]], None, held_by=f["owner"], fact=f["id"], withheld_answer=f["value"])

    for q in out:                                 # what the README promises, checked each time a corpus is made
        hidden = [q.get(k) for k in ("answer", "earlier_answer", "withheld_answer")]
        assert not any(v and v in q["text"] for v in hidden), q["id"]
        assert q["kind"] != "paraphrase" or overlap(q["text"], texts[q["gold_documents"][0]]) < OVERLAP, (q["id"], q["text"])
    assert all(WORDS[0] <= len(t.split()) <= WORDS[1] for t in texts.values())
    return dict(sorted(texts.items())), held, facts, out


def save(folder: Path, texts, held, facts, questions) -> None:
    (folder / "documents").mkdir(parents=True, exist_ok=True)
    if any((folder / "documents").iterdir()):
        raise SystemExit(f"{folder}/documents is not empty; choose another folder")
    put = lambda name, text: (folder / name).write_text(text, encoding="utf-8", newline="\n")
    for doc, text in texts.items():
        put(f"documents/{doc}.txt", text)
    put("owners.json", json.dumps(held, indent=1) + "\n")
    put("facts.json", "[\n" + ",\n".join(json.dumps(f, ensure_ascii=False) for f in facts) + "\n]\n")
    put("questions.jsonl", "".join(json.dumps(q, ensure_ascii=False) + "\n" for q in questions))


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--docs", type=int, default=10000)
    p.add_argument("--owners", type=int, default=200)
    p.add_argument("--questions", type=int, default=1500)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--big-owner", action="store_true", help="put every document under one owner")
    p.add_argument("--out", type=Path, required=True)
    a = p.parse_args()
    made = make(a.docs, a.owners, a.seed, a.questions, a.big_owner)
    save(a.out, *made)
    print(f"{len(made[0])} documents, {len(made[1])} owners, {len(made[2])} facts, {len(made[3])} questions in {a.out}")


if __name__ == "__main__":
    main()
