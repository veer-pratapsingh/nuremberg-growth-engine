"""An account-level API error must escape the per-company handler; an ordinary one must not. Both providers."""
import json
from types import SimpleNamespace as N
import anthropic, httpx, openai, pytest
from engine.common import llm
from engine.graphs import leads

def reply(code): return httpx.Response(code, request=httpx.Request("POST", "http://x"))
def refuse(err, gpt, monkeypatch):
    def parse(**k): raise err
    monkeypatch.setattr(llm, "GPT", gpt)
    monkeypatch.setattr(llm, "_client", N(responses=N(parse=parse), beta=N(messages=N(parse=parse))))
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
    monkeypatch.setattr(llm, "GPT", gpt); monkeypatch.setattr(llm, "create", create)
    assert llm.agent("p", [{"name": "t", "description": "", "input_schema": {}}], lambda n, a: seen.append(n) or "x", {}, 2) == {"a": 1} and len(seen) == 2
