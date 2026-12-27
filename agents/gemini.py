"""Gemini access for both agent frameworks, through one SDK (google-genai).

CrewAI uses its own Gemini provider, which sits on the same SDK. AutoGen has no Gemini client, so GeminiClient below
implements AutoGen's ChatCompletionClient for plain text (the FocusFlow agents use no tools).

Settings (environment):
  GEMINI_API_KEY          required
  FOCUSFLOW_MODEL         default gemini-3.5-flash-lite
  GEMINI_VERTEX_EXPRESS   "true" if the key only works on Vertex AI Express mode (some keys beginning "AQ." do)
  GEMINI_API_BASE         optional; used by the tests to point at a stand-in server
Retries and the fallback model are in retry.py.
"""
import functools, os, ssl
import certifi, requests   # installed with google-genai
from google import genai
from google.genai import types
from autogen_core.models import (AssistantMessage, ChatCompletionClient, CreateResult, ModelInfo, RequestUsage, SystemMessage, UserMessage)
import retry

MODEL = os.getenv("FOCUSFLOW_MODEL") or retry.PRIMARY
KEY = lambda: os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or ""
EXPRESS = lambda: os.getenv("GEMINI_VERTEX_EXPRESS", "").lower() == "true"
BASE = lambda: os.getenv("GEMINI_API_BASE") or None


def timeout_ms() -> int:
    """How long one call to Gemini may take before it is abandoned (default 90 seconds), so a stalled call cannot hold a job slot for ever."""
    try:
        return max(1000, int(os.getenv("GEMINI_TIMEOUT_MS", "90000")))
    except ValueError:
        return 90000


def call_seconds(chars: int) -> float:
    """How long one call that writes notes from this much text may take: 45 seconds and 0.9 for each 1,000 characters, at most 150.
    GEMINI_TIMEOUT_MS, where it is set, is the limit for every call instead."""
    return timeout_ms() / 1000 if os.getenv("GEMINI_TIMEOUT_MS") else min(150.0, 45 + 0.9 * chars / 1000)


@functools.lru_cache(maxsize=1)
def tls() -> ssl.SSLContext:
    """The certificates that the SDK would read again for each client, read once. The server's certificate is still checked."""
    return ssl.create_default_context(cafile=os.getenv("SSL_CERT_FILE", certifi.where()), capath=os.getenv("SSL_CERT_DIR"))


def http_options(seconds: float | None = None) -> types.HttpOptions:
    t = int(seconds * 1000) if seconds else timeout_ms()
    if EXPRESS() and not BASE():        # the SDK may use a client certificate here, so its own way is kept
        return types.HttpOptions(api_version="v1", timeout=t)
    shared = {"client_args": {"verify": tls()}, "async_client_args": {"verify": tls(), "ssl": tls()}}     # the SDK reads "verify" for httpx, "ssl" for aiohttp
    return types.HttpOptions(base_url=BASE(), timeout=t, **shared) if BASE() else types.HttpOptions(timeout=t, **shared)


def make_client() -> genai.Client:
    if not KEY():
        raise RuntimeError("GEMINI_API_KEY is not set. Put it in the .env file at the project root.")
    return genai.Client(api_key=KEY(), vertexai=EXPRESS() and not BASE(), http_options=http_options())


def key_state() -> tuple[str, int | None]:
    """One GET on the configured model, which costs nothing: ("ok" | "rejected" | "missing" | "unreachable", HTTP status).
    The key goes in a header, never in the URL, and neither it nor an error's own words leave this function."""
    if not KEY():
        return "missing", None
    if EXPRESS() and not BASE():   # an Express key is not known to be able to ask for a model, so it is not judged
        return "unreachable", None
    try:
        r = requests.get(f"{BASE() or 'https://generativelanguage.googleapis.com'}/v1beta/models/{MODEL}", headers={"x-goog-api-key": KEY()}, timeout=5, allow_redirects=False)
    except Exception:
        return "unreachable", None
    if r.status_code in (401, 403) or (r.status_code == 400 and "API_KEY_INVALID" in r.text):   # Gemini answers 400 to a key it does not know
        return "rejected", r.status_code
    return ("ok" if r.status_code in (200, 404) else "unreachable"), r.status_code   # 404: the key was accepted, the model was not found


def limited(config, max_tokens=None, schema=None, thinking=None):
    """The request settings with the output cap and, where given, the shape the answer must take and how much the model may think."""
    extra = {**({"max_output_tokens": max_tokens} if max_tokens else {}), **({"response_mime_type": "application/json", "response_schema": schema} if schema else {}), **({"thinking_config": {"thinking_level": thinking}} if thinking else {})}
    base = config if config is not None else types.GenerateContentConfig()
    return types.GenerateContentConfig.model_validate({**base.model_dump(exclude_none=True), **extra}) if extra else config


def crew_llm(job=None, max_tokens=None, schema=None, thinking=None):
    """The CrewAI model object. CrewAI has no hook for retries, so the one SDK call it makes is wrapped on this object's own client.
    The object answers once: CrewAI asks again after an empty answer, whatever its iteration limit, and that second pass is refused."""
    from crewai import LLM
    llm = LLM(model=f"gemini/{MODEL}", api_key=KEY() or None, use_vertexai=EXPRESS() and not BASE(), client_params={"http_options": http_options(job.call if job else None)})
    models = llm._get_sync_client().models
    send = models.generate_content
    answered = []

    def once(*, model, config=None, **kw):
        if answered:
            raise RuntimeError("The model's answer was empty; a second pass is not made.")
        ask = lambda level: lambda m: send(model=m, config=limited(config, max_tokens, schema, level), **kw)
        out = retry.run(ask(thinking), model, job, plain=ask(None) if thinking else None)
        answered.append(True)
        return out

    models.generate_content = once
    return llm


def _text(m) -> str:
    c = m.content
    return c if isinstance(c, str) else " ".join(x if isinstance(x, str) else "" for x in c)


class GeminiClient(ChatCompletionClient):
    """AutoGen model client for Gemini. Text in, text out; sampling settings are left at the model's defaults."""

    def __init__(self, model: str | None = None, job=None, max_tokens=None, schema=None, thinking=None):
        self._job, self._max_tokens, self._schema, self._thinking = job, max_tokens, schema, thinking
        self._model, self._c, self._used = model or MODEL, make_client(), RequestUsage(prompt_tokens=0, completion_tokens=0)
        self._info = ModelInfo(vision=False, function_calling=False, json_output=False, family="unknown", structured_output=False)

    def _contents(self, messages):
        system, out = [], []
        for m in messages:
            if isinstance(m, SystemMessage):
                system.append(m.content); continue
            role = "model" if isinstance(m, AssistantMessage) else "user"
            text = _text(m)
            if out and out[-1]["role"] == role:          # Gemini wants alternating turns: merge neighbours
                out[-1]["parts"][0]["text"] += "\n\n" + text
            else:
                out.append({"role": role, "parts": [{"text": text}]})
        return "\n\n".join(system) or None, out

    async def create(self, messages, *, tools=[], tool_choice="auto", json_output=None, extra_create_args={}, cancellation_token=None) -> CreateResult:
        system, contents = self._contents(messages)
        def ask(level):
            config = limited(types.GenerateContentConfig(system_instruction=system), self._max_tokens, self._schema, level)
            return lambda m: self._c.aio.models.generate_content(model=m, contents=contents, config=config)
        r = await retry.arun(ask(self._thinking), self._model, self._job, plain=ask(None) if self._thinking else None)
        text = r.text or ""
        if not text:
            raise RuntimeError(f"Gemini returned no text ({getattr(r.candidates[0], 'finish_reason', 'unknown') if r.candidates else 'no candidates'}).")
        u = r.usage_metadata
        usage = RequestUsage(prompt_tokens=getattr(u, "prompt_token_count", 0) or 0, completion_tokens=getattr(u, "candidates_token_count", 0) or 0)
        self._used = RequestUsage(prompt_tokens=self._used.prompt_tokens + usage.prompt_tokens, completion_tokens=self._used.completion_tokens + usage.completion_tokens)
        return CreateResult(finish_reason="stop", content=text, usage=usage, cached=False)

    async def create_stream(self, messages, **kw):
        yield (r := await self.create(messages, **kw)).content
        yield r

    async def close(self) -> None:
        try:
            await self._c.aio.aclose()
        except Exception:
            pass

    def actual_usage(self): return self._used
    def total_usage(self): return self._used
    def count_tokens(self, messages, *, tools=[]): return sum(len(_text(m)) // 4 for m in messages if not isinstance(m, SystemMessage) or True)
    def remaining_tokens(self, messages, *, tools=[]): return max(0, 1_000_000 - self.count_tokens(messages))
    @property
    def capabilities(self): return self._info
    @property
    def model_info(self): return self._info
