"""Retries for Gemini calls, shared by both agent frameworks.

429, 500, 503 and 504 mean that the model is busy. The same model is asked again after growing waits with jitter (about 4, 12 and 30 seconds), at most three
times, waiting at least as long as Retry-After asks and never more than 60 seconds in all; a second 503 ends the attempts on that model at once.
Then one attempt is made on the fallback model, for which the job keeps
the time of a whole call. A call that times out is not repeated at the same size: the job ends, and the API sends the text again in halves.
Every other error is raised at once.
Gemini's quotas are per model. A 429 that names a per-day quota is not retried on that model: the rest of the work moves to the fallback model,
which then has the attempts to itself, and the spent model is not asked again before midnight Pacific time, by this job or a later one.
Only when both are spent is the job stopped for the day. A job that has failed is over: a framework that asks again gets the same error, not another call.
An answer with no text is asked for once more, the same call with the same settings; a second empty one ends the job, recorded as "empty".
A 400 from the fallback model that names the thinking setting is asked once more without that setting. No other error is treated so.
Each job records which limit stopped it, if any: "gemini-day" (the daily quotas of both models) or "gemini-rate" (Gemini refused for now).

Settings (environment):
  FOCUSFLOW_FALLBACK_MODEL   default gemini-3.8-flash (or gemini-3.5-flash-lite when FOCUSFLOW_MODEL is gemini-3.8-flash)
  FOCUSFLOW_MAX_ATTEMPTS     attempts on the main model, 1 to 4 (default 4)
  GEMINI_RETRY_BASE_MS       the first wait (default 4000); the tests make it small
  AGENTS_LIVE_CALL_LIMIT     the most completed model calls this process will make (unset: no limit)
  AGENTS_LIVE_ATTEMPT_LIMIT  the most calls it will try, failures included (default 20 when the limit above is set)
"""
import asyncio, os, random, re, sys, threading, time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from email.utils import parsedate_to_datetime
from google.genai import errors, types

RETRY_CODES = frozenset({429, 500, 503, 504})
ATTEMPT_LIMIT = 4    # the first attempt and three retries
UNAVAILABLE_LIMIT = 2    # 503 answers from the main model before the fallback is tried
GROWTH = (1, 3, 7.5)  # the waits before the second, third and fourth attempt, as multiples of the first
TOTAL_WAIT = 60.0    # the most seconds one job waits for a busy model, in all
RESERVE = 20.0       # seconds of the job kept back for the fallback attempt, where the job does not say how long one call may take
PRIMARY, SECOND = "gemini-3.5-flash-lite", "gemini-3.8-flash"     # the defaults


def FALLBACK() -> str:
    """The second model. Where the main one has been set to our default fallback, the two change places, so there are still two quotas."""
    return os.getenv("FOCUSFLOW_FALLBACK_MODEL") or (PRIMARY if os.getenv("FOCUSFLOW_MODEL") == SECOND else SECOND)


_spent: dict[str, float] = {}     # model -> the time (epoch seconds) its per-day quota resets


def spend(model: str) -> None:
    now = datetime.now(ZoneInfo("America/Los_Angeles"))      # Google resets the per-day quotas at midnight there
    _spent[model] = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), now.tzinfo).timestamp()


def spent(model: str) -> bool:
    return _spent.get(model, 0) > time.time()


class DailyQuota(Exception):
    """The per-day quota of every model that may be used is gone."""
    code = 429

    def __init__(self, models: list[str]):
        super().__init__("the per-day quota is used up for " + " and ".join(models))
        self.models = models


class EmptyAnswer(Exception):
    """Gemini answered twice with no text."""


def _empty(out, asked: str, again: bool, job) -> bool:
    """True when the answer has no text and the call is to be made once more. Raises when it was already made again."""
    if not isinstance(out, types.GenerateContentResponse) or out.text:
        return False
    job.attempts[-1]["outcome"] = "empty"
    reason = getattr((out.candidates or [None])[0], "finish_reason", None)
    said = f"Gemini returned no text on {asked} ({getattr(reason, 'name', reason) or 'no reason given'})"
    if again:
        raise EmptyAnswer(said + ", twice.")
    print(said + ": asking once more", file=sys.stderr)
    return True


THINKING_NAMED = re.compile(r"thinking[ _]?(level|config)", re.I)


def _refused_thinking(e: errors.APIError, asked: str, model: str) -> bool:
    """True for a 400 from the fallback model that names the thinking setting."""
    return e.code == 400 and asked != model and bool(THINKING_NAMED.search(f"{e} {getattr(e, 'details', '')}"))


def _number(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


def max_attempts() -> int:
    return min(ATTEMPT_LIMIT, max(1, _number("FOCUSFLOW_MAX_ATTEMPTS", ATTEMPT_LIMIT)))


_done, _tried, _flying, _lock = 0, 0, 0, threading.Lock()
_hold = 0.0     # monotonic time before which the model queue in service.py starts nothing new


def hold(seconds: float) -> None:
    global _hold
    _hold = max(_hold, time.monotonic() + min(seconds, 300.0))


def held_until() -> float:
    return _hold


def take_call():
    """Makes room for one call. AGENTS_LIVE_CALL_LIMIT caps the calls that complete, so a refused or failed call (a 503) does not use it up;
    AGENTS_LIVE_ATTEMPT_LIMIT caps the calls that are tried (20 when the first is set). Every call taken must be handed to settle()."""
    global _tried, _flying
    limit = _number("AGENTS_LIVE_CALL_LIMIT", -1)
    attempts = _number("AGENTS_LIVE_ATTEMPT_LIMIT", 20 if limit >= 0 else -1)
    with _lock:
        if 0 <= limit <= _done + _flying:
            raise RuntimeError(f"AGENTS_LIVE_CALL_LIMIT of {limit} completed model calls is spent.")
        if 0 <= attempts <= _tried:
            raise RuntimeError(f"AGENTS_LIVE_ATTEMPT_LIMIT of {attempts} attempts is spent.")
        _tried, _flying = _tried + 1, _flying + 1


def settle(completed: bool):
    global _done, _flying
    with _lock:
        _done, _flying = _done + bool(completed), _flying - 1


def outcome_of(e: BaseException | None) -> str:
    """How one attempt ended: an HTTP status, "timeout", "no connection" or "error". An answer with no text is marked "empty" afterwards."""
    if e is None:
        return "200"
    kinds = {c.__name__ for c in type(e).__mro__}     # by name: the SDK has moved between httpx and httpx2, whose classes are not related
    if isinstance(e, (TimeoutError, asyncio.TimeoutError, asyncio.CancelledError)) or "TimeoutException" in kinds:
        return "timeout"     # a job stopped at its time limit cancels the call it is waiting for
    if isinstance(e, errors.APIError):
        return str(e.code)
    return "no connection" if isinstance(e, OSError) or "TransportError" in kinds else "error"


class Job:
    """What one request to this service has cost so far, and whether it is waiting to try again."""

    def __init__(self, seconds: float | None = None, call: float | None = None):
        self.deadline = time.monotonic() + seconds if seconds else None
        self.call, self.waited = call, 0.0       # the longest one call may take, and the seconds spent waiting for a busy model so far
        self.calls, self.retries, self.fallback, self.model = 0, 0, False, None
        self.attempt, self.stopped = 0, False    # attempt: the number being waited for or made again, 0 on a first try
        self.unavailable = 0                     # 503 answers to the call being made
        self.page, self.of = 0, 0                # pages read so far, while a file is being read
        self.cut = 0                             # answers that Gemini ended at the output limit, so their text may stop short
        self.attempts, self._open = [], None     # each finished attempt, and the (start, model) of the one being waited for
        self.usage = []                          # the token counts of each answer: numbers only
        self.setup = False                       # Gemini refused the key, so asking again cannot help until it is changed
        self.limit = None                        # "gemini-day" or "gemini-rate" once a limit has stopped this job
        self.spent = []                          # the models whose per-day quota is gone, when that stopped it
        self.over = None                         # the error that ended it
        self.kept = None                         # what the Summariser wrote, once it has finished

    def begin(self, model: str):
        if self.stopped or (self.deadline is not None and time.monotonic() >= self.deadline):
            raise TimeoutError("The job ran out of time.")   # a thread left behind by a timed-out job must not go on spending calls
        take_call()
        self.calls, self.model = self.calls + 1, model
        self._open = (time.monotonic(), model)

    def end(self, e: BaseException | None = None):
        """Records how the attempt being waited for ended. An attempt is recorded once, so a thread left behind by a stopped job adds nothing."""
        started, self._open = self._open, None
        if started:
            self.attempts.append({"seconds": round(time.monotonic() - started[0], 1), "outcome": outcome_of(e), "model": started[1]})

    def stop(self):
        self.stopped = True
        self.end(TimeoutError())

    def report(self) -> dict:
        return {"calls": self.calls, "retries": self.retries, "fallback": self.fallback, "model": self.model, **({"limit": self.limit} if self.limit else {}), **({"spent": self.spent} if self.spent else {}), **({"cut": self.cut} if self.cut else {}), **({"usage": self.usage[-20:]} if self.usage else {}), **({"setup": True} if self.setup else {})}

    def status(self) -> dict:
        if self.attempt:
            return {"status": "retrying", "attempt": self.attempt, "of": max_attempts()}
        return {"status": "running", **({"page": self.page, "pages": self.of} if self.of else {})}


def _note_cut(out, job: Job) -> None:
    """Counts an answer whose finish reason is MAX_TOKENS."""
    reason = getattr((getattr(out, "candidates", None) or [None])[0], "finish_reason", None)
    job.cut += getattr(reason, "name", reason) == "MAX_TOKENS"


def retry_after(e: errors.APIError) -> float:
    """Seconds the server asked us to wait, or 0. The header is a number of seconds or an HTTP date."""
    value = (getattr(getattr(e, "response", None), "headers", None) or {}).get("retry-after")
    if not value:
        return 0.0
    try:
        return max(0.0, float(value))
    except ValueError:
        try:
            return max(0.0, parsedate_to_datetime(value).timestamp() - time.time())
        except (TypeError, ValueError):
            return 0.0


def backoff(failed_attempts: int) -> float:
    top = max(1, _number("GEMINI_RETRY_BASE_MS", 4000)) / 1000 * GROWTH[min(failed_attempts, len(GROWTH)) - 1]
    return top * (0.75 + random.random() / 4)


def refused_key(e: BaseException | None) -> bool:
    """True when Gemini refused the key: 401, 403, or the 400 it sends for a key it does not know."""
    code = getattr(e, "code", None)
    return code in (401, 403) or (code == 400 and "API_KEY_INVALID" in f"{e} {getattr(e, 'details', '')}")


DAILY = re.compile(r"per ?day|perday|daily", re.I)


def daily_quota(e: Exception) -> bool:
    """True for a 429 whose message or details name a per-day quota (for example quotaId GenerateRequestsPerDayPerProjectPerModel)."""
    return getattr(e, "code", None) == 429 and bool(DAILY.search(f"{e} {getattr(e, 'details', '')}"))


def _first(model: str, job: Job) -> str:
    """The model to begin with: the fallback where the main model has no quota left today."""
    if job.over:
        raise job.over
    job.unavailable = 0
    if not spent(model):
        return model
    if spent(FALLBACK()):
        raise _both_spent(model, job)
    job.fallback = True
    return FALLBACK()


def _both_spent(model: str, job: Job) -> DailyQuota:
    job.limit, job.spent = "gemini-day", list(dict.fromkeys([model, FALLBACK()]))
    return DailyQuota(job.spent)


def _after_failure(e: errors.APIError, n: int, asked: str, model: str, job: Job, last: bool) -> tuple[float, str, int, bool]:
    """After failed attempt n on the model asked: the wait, the next model, the attempts already counted on it, and whether it gets only one.
    Raises when nothing more is to be tried. model is the main model; last says that this was the single fallback attempt."""
    other = FALLBACK()
    if daily_quota(e):
        spend(asked)
        if spent(model) and spent(other):
            raise _both_spent(model, job) from e
        if asked == other:                 # the main model still has quota, but this job has used its attempts on it
            job.limit = "gemini-rate"
            raise e
        print(f"Gemini 429 on {asked}: its per-day quota is used up; going on with {other}", file=sys.stderr)
        job.fallback, job.retries, job.attempt = True, job.retries + 1, 1
        return 0.0, other, 0, False
    if e.code == 429:
        job.limit = "gemini-rate"
    if last or e.code not in RETRY_CODES:
        raise e
    wait_asked = retry_after(e)
    if e.code == 429 and wait_asked:
        hold(wait_asked)              # the whole queue waits, not only this request
    wait = max(backoff(n), wait_asked)
    late = job.waited + wait > TOTAL_WAIT or (job.deadline is not None and time.monotonic() + wait + (job.call or RESERVE) > job.deadline)
    job.unavailable += e.code == 503
    enough = job.unavailable >= UNAVAILABLE_LIMIT and asked != other and not spent(other)     # a fallback that stands alone keeps its attempts
    if n >= max_attempts() or late or enough:
        if asked == other or spent(other):
            raise e
        job.retries, job.attempt, job.fallback = job.retries + 1, n + 1, True
        print(f"Gemini {e.code} on {asked}: trying {other} once", file=sys.stderr)
        return 0.0, other, n, True
    job.retries, job.attempt, job.waited = job.retries + 1, n + 1, job.waited + wait
    print(f"Gemini {e.code} on {asked}: attempt {n + 1} of {max_attempts()} in {wait:.1f} s", file=sys.stderr)
    return wait, asked, n, False


TOKEN_COUNTS = {"prompt": "prompt_token_count", "output": "candidates_token_count", "thinking": "thoughts_token_count", "cached": "cached_content_token_count"}


def _note_usage(out, job: Job) -> None:
    """Keeps the token counts Gemini sent with one answer. A count it did not send is left out; nothing else of the answer is read."""
    metadata = getattr(out, "usage_metadata", None)
    counts = {name: n for name, field in TOKEN_COUNTS.items() if isinstance(n := getattr(metadata, field, None), int)}
    if counts:
        job.usage.append(counts)


def _answered(out, job: Job):
    job.end()
    job.attempt, job.limit = 0, None
    _note_cut(out, job)
    _note_usage(out, job)
    return out


def run(send, model: str, job: Job | None = None, plain=None):
    """send(model) makes one call. plain(model) makes the same call without the thinking setting."""
    job = job or Job()
    try:
        asked, n, last = _first(model, job), 0, False
        again = False      # an empty answer has been asked for again
        while True:
            n, ok = n + 1, False
            job.begin(asked)
            try:
                out = send(asked)
                ok = True
                _answered(out, job)
                if not _empty(out, asked, again, job):
                    return out
                again, n = True, n - 1     # not one of the attempts at a busy model
                continue
            except errors.APIError as e:
                job.end(e)
                if plain and _refused_thinking(e, asked, model):
                    print(f"Gemini 400 on {asked}: it refused the thinking setting; asking once without it", file=sys.stderr)
                    send, plain, n, job.retries = plain, None, n - 1, job.retries + 1
                    continue
                wait, asked, n, last = _after_failure(e, n, asked, model, job, last)
            except BaseException as e:
                job.end(e)
                raise
            finally:
                settle(ok)
            time.sleep(wait)
    except Exception as e:
        job.over = e
        raise


async def arun(send, model: str, job: Job | None = None, plain=None):
    """The same for a coroutine: await send(model) makes one call."""
    job = job or Job()
    try:
        asked, n, last = _first(model, job), 0, False
        again = False      # an empty answer has been asked for again
        while True:
            n, ok = n + 1, False
            job.begin(asked)
            try:
                out = await send(asked)
                ok = True
                _answered(out, job)
                if not _empty(out, asked, again, job):
                    return out
                again, n = True, n - 1     # not one of the attempts at a busy model
                continue
            except errors.APIError as e:
                job.end(e)
                if plain and _refused_thinking(e, asked, model):
                    print(f"Gemini 400 on {asked}: it refused the thinking setting; asking once without it", file=sys.stderr)
                    send, plain, n, job.retries = plain, None, n - 1, job.retries + 1
                    continue
                wait, asked, n, last = _after_failure(e, n, asked, model, job, last)
            except BaseException as e:
                job.end(e)
                raise
            finally:
                settle(ok)
            await asyncio.sleep(wait)
    except Exception as e:
        job.over = e
        raise
