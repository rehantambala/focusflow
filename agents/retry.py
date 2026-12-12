"""Retries for Gemini calls, shared by both agent frameworks.

429, 500, 503 and 504 are retried with exponential backoff and jitter, at most eight attempts, waiting at least as long as Retry-After asks.
When the attempts are spent, or the job has no time left to wait, one attempt is made on the fallback model. Every other error is raised at once.

Settings (environment):
  FOCUSFLOW_FALLBACK_MODEL   default gemini-3.5-flash-lite
  FOCUSFLOW_MAX_ATTEMPTS     attempts on the main model, 1 to 8 (default 8)
  GEMINI_RETRY_BASE_MS       the first wait (default 1000); the tests make it small
  AGENTS_LIVE_CALL_LIMIT     the most model calls this process will make, retries included (unset: no limit)
"""
import asyncio, os, random, sys, threading, time
from email.utils import parsedate_to_datetime
from google.genai import errors

RETRY_CODES = frozenset({429, 500, 503, 504})
ATTEMPT_LIMIT = 8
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


_sent, _lock = 0, threading.Lock()


def take_call():
    """Counts one call against AGENTS_LIVE_CALL_LIMIT, and refuses it when the limit is spent."""
    global _sent
    limit = _number("AGENTS_LIVE_CALL_LIMIT", -1)
    with _lock:
        if 0 <= limit <= _sent:
            raise RuntimeError(f"AGENTS_LIVE_CALL_LIMIT of {limit} model calls is spent.")
        _sent += 1


class Job:
    """What one request to this service has cost so far, and whether it is waiting to try again."""

    def __init__(self, seconds: float | None = None):
        self.deadline = time.monotonic() + seconds if seconds else None
        self.calls, self.retries, self.fallback, self.model = 0, 0, False, None
        self.attempt, self.stopped = 0, False    # attempt: the number being waited for or made again, 0 on a first try

    def begin(self, model: str):
        if self.stopped or (self.deadline is not None and time.monotonic() >= self.deadline):
            raise TimeoutError("The job ran out of time.")   # a thread left behind by a timed-out job must not go on spending calls
        take_call()
        self.calls, self.model = self.calls + 1, model

    def report(self) -> dict:
        return {"calls": self.calls, "retries": self.retries, "fallback": self.fallback, "model": self.model}

    def status(self) -> dict:
        return {"status": "retrying", "attempt": self.attempt, "of": max_attempts()} if self.attempt else {"status": "running"}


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


def _after_failure(e: errors.APIError, n: int, model: str, job: Job) -> float | None:
    """The wait before attempt n + 1 on the same model, or None when it is time for the fallback. Raises e if it must not be retried."""
    if e.code not in RETRY_CODES:
        raise e
    wait = max(backoff(n), retry_after(e))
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
        try:
            out = send(model)
            job.attempt = 0
            return out
        except errors.APIError as e:
            wait = _after_failure(e, n, model, job)
        if wait is None:
            break
        time.sleep(wait)
    job.fallback = True
    job.begin(FALLBACK())
    out = send(FALLBACK())
    job.attempt = 0
    return out


async def arun(send, model: str, job: Job | None = None):
    """The same for a coroutine: await send(model) makes one call."""
    job = job or Job()
    n = 0
    while True:
        n += 1
        job.begin(model)
        try:
            out = await send(model)
            job.attempt = 0
            return out
        except errors.APIError as e:
            wait = _after_failure(e, n, model, job)
        if wait is None:
            break
        await asyncio.sleep(wait)
    job.fallback = True
    job.begin(FALLBACK())
    out = await send(FALLBACK())
    job.attempt = 0
    return out
