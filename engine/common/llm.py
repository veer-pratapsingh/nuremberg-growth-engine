"""One place that talks to the model. LLM_MODEL in .env picks it: a claude-... or a gpt-... name. Structured output only; spend is counted for the runs table."""
import base64, json, os, re, threading
from pathlib import Path
import anthropic, openai, pydantic
from . import config  # noqa: F401  loads .env

MODEL = os.getenv("LLM_MODEL") or "claude-opus-5-6"
GPT = MODEL.startswith("gpt")
PRICE = {"claude-opus-5-6": {"in": 4.00, "out": 20.00, "cache_read": 0.20, "cache_write": 5.00}, "gpt-6-luna": {"in": 0.10, "out": 0.50, "cache_read": 0.01, "cache_write": 0.10}}[MODEL]  # USD per 1M tokens; a new model needs its price here
spend = {"usd": 0.0, "calls": 0}
_lock = threading.Lock()
_client = None

class LLMError(RuntimeError): ...
class AccountStop(BaseException):
    """Spend limit, credit or key problem: no call will work. Not an Exception, so per-company handlers cannot swallow it; the run stops and resumes later."""

def client():
    global _client
    _client = _client or (openai.OpenAI if GPT else anthropic.Anthropic)(max_retries=4)
    return _client

def count(u):
    if GPT: read, write = u.input_tokens_details.cached_tokens, 0; fresh = u.input_tokens - read      # OpenAI counts cached tokens as input, Claude does not
    else: read, write, fresh = u.cache_read_input_tokens or 0, u.cache_creation_input_tokens or 0, u.input_tokens
    usd = (fresh * PRICE["in"] + u.output_tokens * PRICE["out"] + read * PRICE["cache_read"] + write * PRICE["cache_write"]) / 1e6
    with _lock:
        spend["usd"] += usd; spend["calls"] += 1

def create(method="create", **kw):
    """One request with the model, refusal fallback and account check every caller needs."""
    if GPT:
        try: r = getattr(client().responses, method)(model=MODEL, store=False, **kw)
        except (openai.AuthenticationError, openai.PermissionDeniedError) as e: raise AccountStop(str(e)) from e
        except openai.RateLimitError as e:
            if e.code in ("insufficient_quota", "billing_hard_limit_reached"): raise AccountStop(str(e)) from e
            raise
        count(r.usage); return r
    try:
        r = getattr(client().beta.messages, method)(model=MODEL, betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kw)
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as e: raise AccountStop(str(e)) from e
    except anthropic.BadRequestError as e:
        if re.search(r"usage limits|credit balance", str(e)): raise AccountStop(str(e)) from e
        raise
    count(r.usage); return r

def ask(schema: type[pydantic.BaseModel], system: str, user: str, effort="low", image: Path | None = None):
    """Return a validated `schema` instance. One retry on unusable output, then LLMError."""
    img = base64.standard_b64encode(image.read_bytes()).decode() if image else None
    if GPT:
        content = [{"type": "input_image", "image_url": f"data:image/png;base64,{img}", "detail": "high"}] * bool(img) + [{"type": "input_text", "text": user}]
        kw = dict(max_output_tokens=16000, instructions=system, text_format=schema, reasoning={"effort": effort}, input=[{"role": "user", "content": content}])
    else:
        content = [{"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": img}}] * bool(img) + [{"type": "text", "text": user}]
        kw = dict(max_tokens=16000, system=system, output_format=schema, output_config={"effort": effort}, messages=[{"role": "user", "content": content}])
    why = ""
    for _ in range(2):
        try:
            r = create("parse", **kw)
        except (pydantic.ValidationError, ValueError) as e:
            why = f"invalid JSON: {e}"; continue
        out, why = (r.output_parsed, f"status {r.status}") if GPT else (r.parsed_output, f"stop_reason {r.stop_reason}")
        if out is not None and why in ("status completed", "stop_reason end_turn"): return out
    raise LLMError(why)

def agent(prompt: str, tools: list[dict], run, schema: dict, budget: int) -> dict | None:
    """The model picks its own tools; run(name, args) answers each call. At most `budget` calls, then it must answer."""
    msgs = [{"role": "user", "content": prompt}]
    if GPT: kw = dict(max_output_tokens=8000, include=["reasoning.encrypted_content"], reasoning={"effort": "medium"}, text={"format": {"type": "json_schema", "name": "answer", "strict": True, "schema": schema}},
                      tools=[{"type": "function", "name": t["name"], "description": t["description"], "parameters": t["input_schema"], "strict": True} for t in tools])
    else: kw = dict(max_tokens=8000, tools=[{**t, "strict": True} for t in tools], output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}})
    while budget >= -3:
        r = create(**kw, **{"input" if GPT else "messages": msgs})
        calls = [(b.call_id, b.name, json.loads(b.arguments)) for b in r.output if b.type == "function_call"] if GPT else [(b.id, b.name, b.input) for b in r.content if b.type == "tool_use"] if r.stop_reason == "tool_use" else []
        if not calls:
            if (r.status != "completed") if GPT else (r.stop_reason != "end_turn"): return None
            txt = r.output_text if GPT else next(b.text for b in r.content if b.type == "text")
            return json.loads(txt) if txt else None
        res = []
        for cid, name, args in calls:
            txt = (run(name, args) if budget > 0 else "No tool calls left. Answer now.") or "no results"; budget -= 1
            res.append({"type": "function_call_output", "call_id": cid, "output": txt} if GPT else {"type": "tool_result", "tool_use_id": cid, "content": txt})
        msgs += [*r.output, *res] if GPT else [{"role": "assistant", "content": r.content}, {"role": "user", "content": res}]
    return None
