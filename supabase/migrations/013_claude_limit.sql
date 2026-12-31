-- What Claude cost per month, so the limit in engine/common/llm.py survives restarts and holds for every run together.
create table if not exists engine.claude_spend (month date primary key, usd numeric(10,6) not null default 0);
grant select, insert, update on engine.claude_spend to engine_worker;
