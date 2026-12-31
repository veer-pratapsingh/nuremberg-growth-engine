# Nuremberg growth engine

Four connected builds that find Nuremberg companies, write to them, make the ads and catch sign-ups. Nothing is ever sent to a company: outreach ends as a file, calls are simulations.

Built for a job application. This is not an official Bella&Bona project, and Bella&Bona did not commission or approve the ads and texts in it.

**Try it:** [lunch cost calculator](https://lunch-rechner-fallstudie.vercel.app/) (public, German) · [dashboard](https://lunch-rechner-fallstudie.vercel.app/ops) (login on request)

## Status on 31 December 2026

| Build | Runs today | Still missing |
| --- | --- | --- |
| 1 Lead engine | 57 Nuremberg companies, scored, with a source for each fact. Regensburg ran as a second city without code changes | |
| 2 Outreach engine | Five steps for each of the top 10, approval and consent lock, release to file, voice agent with 10 passed text rehearsals | The recorded call |
| 3 Creative engine | [30 creatives](outputs/creatives) in 4 formats and 12 angles, [manifest](outputs/creatives/manifest.csv), two trap briefs [refused](outputs/creatives_rejected), learning loop | Real ad results. The ones here are invented |
| 4 Inbound asset | Live. Sign-up, email, double opt-in, sales task: 18 of 18 live checks pass | Mail reaches only our test inbox until a sending domain is verified |

The company lists and letters name real people, so they are not in this public repository. Reviewers get them as separate files and in the dashboard.

The dashboard's Start button and the release of approved drafts work while a worker runs (`python -m engine worker`). Tested live on 31 December: an approved letter became a PDF, an approved email was held for missing consent, and a new city was found, read and scored in 3.5 minutes.

Numbers, 30-day plan and legal limits are on one page: [numbers_and_30_day_plan.pdf](docs/numbers_and_30_day_plan.pdf).

## How it fits together

```
job board, news, company websites
        │
   1 Lead engine ──► companies, signals, score ──► 2 Outreach: draft ► person approves ► consent check ► file
        ▲                      │                              └► voice agent ► call result ─┐
        │                      ▼                                                            ▼
   4 Calculator ──► sign-up, consent, email ──────────────────────────────────────────► pipeline (CRM)
        ▲                                                                                   │
   3 Creative engine: brief ► copy ► render ► check ► file ◄── results per angle ◄──────────┘
```

- **The database is the only handover.** Each build is a LangGraph graph that reads and writes Postgres tables, so any one can stop, rerun or be replaced alone.
- **Evidence or "unknown".** The model must quote its source word for word, and code checks that the quote is on the page. Otherwise the field stays "unknown".
- **The lock is in the database.** A trigger refuses to release a draft without an approval, an email without a confirmed opt-in, and anything to a company that objected. Editing approved text sends it back to draft.
- **The engine has its own database login.** It reaches nine tables. It cannot approve a draft, record a consent or read user accounts.
- **Writing steps cannot search.** The copywriter sees only `config/facts.yaml` and stored evidence.

| Folder | Content |
| --- | --- |
| `config/` | City, search phrases, scoring, personas, ad angles, facts, plan numbers. Changing these needs no code |
| `engine/` | The four graphs, voice agent, worker |
| `web/` | Calculator, dashboard and API routes (Next.js) |
| `supabase/migrations/` | Tables, access rules, approval lock |
| `db/` | Stand-ins for Supabase features in the local test database |
| `scripts/` | One-time setup, deploy, live check, one-page numbers |
| `tests/` | Offline tests against a real local Postgres |

## Run it

You need Python 3.12, Node 22 and ffmpeg.

```
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      (Linux, Mac: .venv/bin/pip)
.venv/Scripts/playwright install chromium
.venv/Scripts/python -m pytest                     needs no keys
```

Copy `.env.example` to `.env`. With `LOCAL_DB=1` set, only `LLM_MODEL` and its key are needed. For the full system fill in the rest, then run `scripts/migrate.py`, `scripts/engine_login.py`, `scripts/users.py`, `python -m engine.voice` and `scripts/deploy.py` once each.

| Command (`python -m engine …`) | Does |
| --- | --- |
| `leads --city Regensburg --limit 20` | Finds, reads and scores companies in any German city |
| `rescore --city Nürnberg` | Applies a changed `scoring.yaml` without any web call |
| `outreach` | Drafts five steps for each of the top 10 |
| `creatives` | Makes the batch of 30. `--only ANGLE` makes one angle |
| `creatives --persona hr --angle rut --hook "…" --format static` | One brief in, one creative out |
| `creatives --learn` | Reads results, plans the next batch |
| `worker` | Runs what the dashboard's Start button requests, releases approved drafts, enriches sign-ups |

A weekly run is scheduled in the database for Mondays 06:00 UTC. It starts only while a worker is running. An interrupted run continues with `resume --run ID`.

## Scoring

Up to 60 points for fit and 40 for signals, all in [scoring.yaml](config/scoring.yaml). Each company in the dashboard shows its points line by line. A canteen costs 15 points, and an old signal counts half.

## How good is the data?

- For the top 12 in Nuremberg, all of Regensburg and every office move we loaded each source again: **69 of 69 quotes were there**.
- 23 of 57 companies have no headcount, because no local figure is published. Others are estimates from company-wide totals, and the reason is stored next to each.
- 45 of 57 have a named contact. Several are recruiting contacts or group-level board members, so sales should confirm them before a letter goes out.
- 47 of 57 have a local address, 23 of them with a house number.
- Company size and canteen are the weakest fields. A person should check the list before anything is posted.

## Tools

| Job | Used | Only proposed |
| --- | --- | --- |
| Orchestration | LangGraph, Python | Cloud server for the worker |
| Reading, writing, checks | GPT-6 Luna for the last runs, all drafts and creatives. Claude Opus 5.6 read most of the Nuremberg websites. `LLM_MODEL` switches between them | |
| Company data | Federal job board interface, company websites, ddgs search | Paid search service |
| Database, login | Supabase | HubSpot or Pipedrive sync |
| Website, dashboard | Next.js on Vercel | |
| Voice | ElevenLabs agent in the browser, Claude Haiku 5.5 | German phone number |
| Creatives | Playwright, ffmpeg, edge-tts | Bella&Bona's own food photos, licensed voices |
| Email | Resend | Verified sending domain |
| Ads, letters, tastings | None. `creative_results.csv` is invented and marked MOCK DATA | LinkedIn, Meta, print service |

## Known limits

- edge-tts uses an unofficial Microsoft endpoint. Swap it before commercial use.
- Vercel's free plan does not allow commercial use, and Supabase's free plan pauses after a quiet week.
- Free search refuses after about 50 queries, so a run searches the job board first and spends web searches last.
- The legal rules here are our reading of public guidance. A German lawyer must confirm them.
