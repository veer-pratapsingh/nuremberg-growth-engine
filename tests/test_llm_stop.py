"""An account-level API error must escape the per-company handler; an ordinary one must not. Both providers."""
import json
from types import SimpleNamespace as N
import anthropic, httpx, openai, pytest
from engine.common import llm
from engine.graphs import leads

def reply(code): return httpx.Response(code, request=httpx.Request("POST", "http://x"))
def refuse(err, gpt, monkeypatch):
    def parse(**k): raise err
    monkeypatch.setattr(llm, "MODEL", "gpt-6-luna" if gpt else "claude-opus-5-6"); fake = N(responses=N(parse=parse), beta=N(messages=N(parse=parse)))
    monkeypatch.setattr(llm, "_clients", {True: fake, False: fake})
    monkeypatch.setattr(leads.web, "_get", lambda *a: None)
    monkeypatch.setattr(leads, "enrich_company", lambda c, city: llm.ask(leads.Move, "s", "u"))
    return leads.enrich({"company": {"name": "A", "domain": "a.de", "jobs": []}, "city": "X"})

@pytest.mark.parametrize("gpt,err", [(False, anthropic.BadRequestError("You have reached your specified API usage limits.", response=reply(400), body=None)),
                                     (True, openai.RateLimitError("quota", response=reply(429), body={"code": "insufficient_quota"}))])
def test_limit_stops_the_run(gpt, err, monkeypatch):
    with pytest.raises(llm.AccountStop): refuse(err, gpt, monkeypatch)

@pytest.mark.parametrize("gpt,err", [(False, anthropic.BadRequestError("image too large", response=reply(400), body=None)), (True, openai.RateLimitError("slow down", response=reply(429), body={"code": "rate_limit_exceeded"}))])
def test_other_error_skips_one_company(gpt, err, monkeypatch):
    assert refuse(err, gpt, monkeypatch)["errors"][0]["company"] == "A"

@pytest.mark.parametrize("gpt", [False, True])
def test_agent_stays_within_its_budget(gpt, monkeypatch):
    seen, asked = [], []
    def create(**k):
        asked.append(1); done = len(asked) == 4
        if gpt: return N(status="completed", output_text='{"a": 1}', output=[] if done else [N(type="function_call", call_id="c", name="t", arguments="{}")])
        return N(stop_reason="end_turn" if done else "tool_use", content=[N(type="text", text='{"a": 1}')] if done else [N(type="tool_use", id="c", name="t", input={})])
    monkeypatch.setattr(llm, "MODEL", "gpt-6-luna" if gpt else "claude-opus-5-6"); monkeypatch.setattr(llm, "create", create)
    assert llm.agent("p", [{"name": "t", "description": "", "input_schema": {}}], lambda n, a: seen.append(n) or "x", {}, 2) == {"a": 1} and len(seen) == 2

def test_claude_writes_until_its_month_is_used_up(monkeypatch):
    from engine.common.db import one, q
    q("delete from engine.claude_spend"); used = []
    def parse(**k): used.append(k["model"]); return N(output_parsed="x", parsed_output="x", status="completed", stop_reason="end_turn", usage=N(input_tokens=0, output_tokens=300_000, cache_read_input_tokens=0, cache_creation_input_tokens=0, input_tokens_details=N(cached_tokens=0)))
    fake = N(responses=N(parse=parse), beta=N(messages=N(parse=parse)))
    for k, v in {"MODEL": "gpt-6-luna", "WRITER": "claude-opus-5-6", "LIMIT": 10.0, "_clients": {True: fake, False: fake}, "spend": {"usd": 0.0, "calls": 0, "over_limit": 0}}.items(): monkeypatch.setattr(llm, k, v)
    llm.ask(leads.Move, "s", "u"); [llm.ask(leads.Move, "s", "u", write=True) for _ in range(3)]      # 6 dollars a text
    assert used == ["gpt-6-luna", "claude-opus-5-6", "claude-opus-5-6", "gpt-6-luna"] and llm.spend["over_limit"] == 1
    assert one("select usd from engine.claude_spend")["usd"] == 12
    q("update engine.claude_spend set month = month - interval '1 month'"); llm.ask(leads.Move, "s", "u", write=True)
    assert used[-1] == "claude-opus-5-6"; q("delete from engine.claude_spend")
