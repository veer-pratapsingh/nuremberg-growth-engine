"""One place that talks to the models. LLM_MODEL in .env reads and checks, LLM_WRITER writes letters and ads (empty: the same one). Each is a claude-... or a gpt-... name.
Structured output only; spend is counted for the runs table."""
import base64, json, os, re, threading
from pathlib import Path
import anthropic, openai, pydantic
from . import config  # noqa: F401  loads .env
from .db import one, q

MODEL = os.getenv("LLM_MODEL") or "claude-opus-5-6"
WRITER = os.getenv("LLM_WRITER") or MODEL
LIMIT = float(os.getenv("CLAUDE_LIMIT_USD") or 10)      # USD a month; above it LLM_MODEL writes too
PRICE = {"claude-opus-5-6": {"in": 4.00, "out": 20.00, "cache_read": 0.20, "cache_write": 5.00}, "gpt-6-luna": {"in": 0.10, "out": 0.50, "cache_read": 0.01, "cache_write": 0.10}}  # USD per 1M tokens; a new model needs its price here
assert {MODEL, WRITER} <= PRICE.keys(), "LLM_MODEL or LLM_WRITER has no price in engine/common/llm.py"
spend = {"usd": 0.0, "calls": 0, "over_limit": 0}
_lock = threading.Lock()
_clients = {}

class LLMError(RuntimeError): ...
class AccountStop(BaseException):
    """Spend limit, credit or key problem: no call will work. Not an Exception, so per-company handlers cannot swallow it; the run stops and resumes later."""

def is_gpt(model): return model.startswith("gpt")
def client(model):
    with _lock:
        if is_gpt(model) not in _clients: _clients[is_gpt(model)] = (openai.OpenAI if is_gpt(model) else anthropic.Anthropic)(max_retries=4)
        return _clients[is_gpt(model)]

def writer() -> str:
    """The model for letters and ads, until its month is used up. shortcut: calls already running may pass the limit by a few cents, reserve per call if that matters."""
    if WRITER == MODEL or is_gpt(WRITER): return WRITER
    if (one("select usd from engine.claude_spend where month=date_trunc('month', now())::date") or {"usd": 0})["usd"] < LIMIT: return WRITER
    with _lock: spend["over_limit"] += 1
    return MODEL

def count(u, model):
    p = PRICE[model]
    if is_gpt(model): read, write = u.input_tokens_details.cached_tokens, 0; fresh = u.input_tokens - read      # OpenAI counts cached tokens as input, Claude does not
    else: read, write, fresh = u.cache_read_input_tokens or 0, u.cache_creation_input_tokens or 0, u.input_tokens
    usd = (fresh * p["in"] + u.output_tokens * p["out"] + read * p["cache_read"] + write * p["cache_write"]) / 1e6
    with _lock:
        spend["usd"] += usd; spend["calls"] += 1
    if model == WRITER != MODEL and not is_gpt(model):
        q("insert into engine.claude_spend (month, usd) values (date_trunc('month', now())::date, %s) on conflict (month) do update set usd=claude_spend.usd+excluded.usd", usd)

def create(method="create", model=MODEL, **kw):
    """One request with the model, refusal fallback and account check every caller needs."""
    if is_gpt(model):
        try: r = getattr(client(model).responses, method)(model=model, store=False, **kw)
        except (openai.AuthenticationError, openai.PermissionDeniedError) as e: raise AccountStop(str(e)) from e
        except openai.RateLimitError as e:
            if e.code in ("insufficient_quota", "billing_hard_limit_reached"): raise AccountStop(str(e)) from e
            raise
        count(r.usage, model); return r
    try:
        r = getattr(client(model).beta.messages, method)(model=model, betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kw)
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as e: raise AccountStop(str(e)) from e
    except anthropic.BadRequestError as e:
        if re.search(r"usage limits|credit balance", str(e)): raise AccountStop(str(e)) from e
        raise
    count(r.usage, model); return r

def ask(schema: type[pydantic.BaseModel], system: str, user: str, effort="low", image: Path | None = None, write=False):
    """Return a validated `schema` instance. One retry on unusable output, then LLMError. `write`: text for a reader, so the writer model does it."""
    model = writer() if write else MODEL; gpt = is_gpt(model)
    img = base64.standard_b64encode(image.read_bytes()).decode() if image else None
    if gpt:
        content = [{"type": "input_image", "image_url": f"data:image/png;base64,{img}", "detail": "high"}] * bool(img) + [{"type": "input_text", "text": user}]
        kw = dict(max_output_tokens=16000, instructions=system, text_format=schema, reasoning={"effort": effort}, input=[{"role": "user", "content": content}])
    else:
        content = [{"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": img}}] * bool(img) + [{"type": "text", "text": user}]
        kw = dict(max_tokens=16000, system=system, output_format=schema, output_config={"effort": effort}, messages=[{"role": "user", "content": content}])
    why = ""
    for _ in range(2):
        try:
            r = create("parse", model, **kw)
        except (pydantic.ValidationError, ValueError) as e:
            why = f"invalid JSON: {e}"; continue
        out, why = (r.output_parsed, f"status {r.status}") if gpt else (r.parsed_output, f"stop_reason {r.stop_reason}")
        if out is not None and why in ("status completed", "stop_reason end_turn"): return out
    raise LLMError(why)

def agent(prompt: str, tools: list[dict], run, schema: dict, budget: int) -> dict | None:
    """The model picks its own tools; run(name, args) answers each call. At most `budget` calls, then it must answer."""
    msgs = [{"role": "user", "content": prompt}]; gpt = is_gpt(MODEL)
    if gpt: kw = dict(max_output_tokens=8000, include=["reasoning.encrypted_content"], reasoning={"effort": "medium"}, text={"format": {"type": "json_schema", "name": "answer", "strict": True, "schema": schema}},
                      tools=[{"type": "function", "name": t["name"], "description": t["description"], "parameters": t["input_schema"], "strict": True} for t in tools])
    else: kw = dict(max_tokens=8000, tools=[{**t, "strict": True} for t in tools], output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}})
    while budget >= -3:
        r = create(**kw, **{"input" if gpt else "messages": msgs})
        calls = [(b.call_id, b.name, json.loads(b.arguments)) for b in r.output if b.type == "function_call"] if gpt else [(b.id, b.name, b.input) for b in r.content if b.type == "tool_use"] if r.stop_reason == "tool_use" else []
        if not calls:
            if (r.status != "completed") if gpt else (r.stop_reason != "end_turn"): return None
            txt = r.output_text if gpt else next(b.text for b in r.content if b.type == "text")
            return json.loads(txt) if txt else None
        res = []
        for cid, name, args in calls:
            txt = (run(name, args) if budget > 0 else "No tool calls left. Answer now.") or "no results"; budget -= 1
            res.append({"type": "function_call_output", "call_id": cid, "output": txt} if gpt else {"type": "tool_result", "tool_use_id": cid, "content": txt})
        msgs += [*r.output, *res] if gpt else [{"role": "assistant", "content": r.content}, {"role": "user", "content": res}]
    return None
