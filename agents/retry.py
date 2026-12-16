"""Retries for Gemini calls, shared by both agent frameworks.

429, 500, 503 and 504 are retried with exponential backoff and jitter, at most three retries (four attempts), waiting at least as long as Retry-After asks.
When the attempts are spent, or the job has no time left to wait, one attempt is made on the fallback model. Every other error is raised at once.
A 429 that names a per-day quota is not retried and gets no fallback: the day's allowance is gone, and asking again only spends attempts.
Each job records which limit stopped it, if any: "gemini-day" (Gemini's daily quota) or "gemini-rate" (Gemini refused for now).

Settings (environment):
  FOCUSFLOW_FALLBACK_MODEL   default gemini-3.5-flash-lite
  FOCUSFLOW_MAX_ATTEMPTS     attempts on the main model, 1 to 4 (default 4)
  GEMINI_RETRY_BASE_MS       the first wait (default 1000); the tests make it small
  AGENTS_LIVE_CALL_LIMIT     the most completed model calls this process will make (unset: no limit)
  AGENTS_LIVE_ATTEMPT_LIMIT  the most calls it will try, failures included (default 20 when the limit above is set)
"""
import asyncio, os, random, re, sys, threading, time
import httpx
from email.utils import parsedate_to_datetime
from google.genai import errors

RETRY_CODES = frozenset({429, 500, 503, 504})
ATTEMPT_LIMIT = 4    # the first attempt and three retries
MAX_WAIT = 20.0      # the longest backoff between two attempts, in seconds (Retry-After may ask for longer)
RESERVE = 20.0       # seconds of the job kept back for the fallback attempt
FALLBACK = lambda: os.getenv("FOCUSFLOW_FALLBACK_MODEL") or "gemini-3.5-flash-lite"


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
    """How one attempt ended: an HTTP status, "timeout", "no connection" or "error"."""
    if e is None:
        return "200"
    if isinstance(e, (TimeoutError, asyncio.TimeoutError, asyncio.CancelledError, httpx.TimeoutException)):
        return "timeout"     # a job stopped at its time limit cancels the call it is waiting for
    if isinstance(e, errors.APIError):
        return str(e.code)
    return "no connection" if isinstance(e, (httpx.TransportError, OSError)) else "error"


class Job:
    """What one request to this service has cost so far, and whether it is waiting to try again."""

    def __init__(self, seconds: float | None = None):
        self.deadline = time.monotonic() + seconds if seconds else None
        self.calls, self.retries, self.fallback, self.model = 0, 0, False, None
        self.attempt, self.stopped = 0, False    # attempt: the number being waited for or made again, 0 on a first try
        self.page, self.of = 0, 0                # pages read so far, while a file is being read
        self.cut = 0                             # answers that Gemini ended at the output limit, so their text may stop short
        self.attempts, self._open = [], None     # each finished attempt, and the (start, model) of the one being waited for
        self.limit = None                        # "gemini-day" or "gemini-rate" once a limit has stopped this job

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
        return {"calls": self.calls, "retries": self.retries, "fallback": self.fallback, "model": self.model, **({"limit": self.limit} if self.limit else {}), **({"cut": self.cut} if self.cut else {})}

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
    top = min(MAX_WAIT, max(1, _number("GEMINI_RETRY_BASE_MS", 1000)) / 1000 * 2 ** (failed_attempts - 1))
    return top / 2 + random.random() * top / 2


DAILY = re.compile(r"per ?day|perday|daily", re.I)


def daily_quota(e: Exception) -> bool:
    """True for a 429 whose message or details name a per-day quota (for example quotaId GenerateRequestsPerDayPerProjectPerModel)."""
    return getattr(e, "code", None) == 429 and bool(DAILY.search(f"{e} {getattr(e, 'details', '')}"))


def _after_failure(e: errors.APIError, n: int, model: str, job: Job) -> float | None:
    """The wait before attempt n + 1 on the same model, or None when it is time for the fallback. Raises e if it must not be retried."""
    if daily_quota(e):
        job.limit = "gemini-day"
        print(f"Gemini 429 on {model}: the per-day quota is used up; not retried", file=sys.stderr)
        raise e
    if e.code not in RETRY_CODES:
        raise e
    if e.code == 429:
        job.limit = "gemini-rate"
    asked = retry_after(e)
    if e.code == 429 and asked:
        hold(asked)              # the whole queue waits, not only this request
    wait = max(backoff(n), asked)
    late = job.deadline is not None and time.monotonic() + wait + RESERVE > job.deadline
    last = n >= max_attempts() or late
    job.retries, job.attempt = job.retries + 1, n + 1
    print(f"Gemini {e.code} on {model}: " + (f"trying {FALLBACK()} once" if last else f"attempt {n + 1} of {max_attempts()} in {wait:.1f} s"), file=sys.stderr)
    return None if last else wait


def run(send, model: str, job: Job | None = None):
    """send(model) makes one call."""
    job = job or Job()
    n = 0
    while True:
        n += 1
        job.begin(model)
        ok = False
        try:
            out = send(model)
            job.end()
            ok, job.attempt, job.limit = True, 0, None
            _note_cut(out, job)
            return out
        except errors.APIError as e:
            job.end(e)
            wait = _after_failure(e, n, model, job)
        except BaseException as e:
            job.end(e)
            raise
        finally:
            settle(ok)
        if wait is None:
            break
        time.sleep(wait)
    job.fallback = True
    job.begin(FALLBACK())
    ok = False
    try:
        out = send(FALLBACK())
        job.end()
        ok, job.attempt, job.limit = True, 0, None
        _note_cut(out, job)
        return out
    except BaseException as e:
        job.end(e)
        raise
    finally:
        settle(ok)


async def arun(send, model: str, job: Job | None = None):
    """The same for a coroutine: await send(model) makes one call."""
    job = job or Job()
    n = 0
    while True:
        n += 1
        job.begin(model)
        ok = False
        try:
            out = await send(model)
            job.end()
            ok, job.attempt, job.limit = True, 0, None
            _note_cut(out, job)
            return out
        except errors.APIError as e:
            job.end(e)
            wait = _after_failure(e, n, model, job)
        except BaseException as e:
            job.end(e)
            raise
        finally:
            settle(ok)
        if wait is None:
            break
        await asyncio.sleep(wait)
    job.fallback = True
    job.begin(FALLBACK())
    ok = False
    try:
        out = await send(FALLBACK())
        job.end()
        ok, job.attempt, job.limit = True, 0, None
        _note_cut(out, job)
        return out
    except BaseException as e:
        job.end(e)
        raise
    finally:
        settle(ok)
