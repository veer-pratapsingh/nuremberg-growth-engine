# Nuremberg growth engine

Four connected builds that find Nuremberg companies, write to them, make the ads and catch sign-ups. Nothing is ever sent to a company: outreach ends as a file, calls are simulations.

Built for a job application. This is not an official Bella&Bona project, and Bella&Bona did not commission or approve the ads and texts in it.

**Try it:** [lunch cost calculator](https://lunch-rechner-fallstudie.vercel.app/) (public, German) · [dashboard](https://lunch-rechner-fallstudie.vercel.app/ops) (login on request). Nothing to install: the website runs on Vercel, the worker on Render.

## Status on 31 December 2026

| Build | Runs today | Still missing |
| --- | --- | --- |
| 1 Lead engine | 51 Nuremberg companies, scored, with a source for each fact. Regensburg ran as a second city without code changes | |
| 2 Outreach engine | Five steps for each of the top 10, approval and consent lock, release to file, voice agent with 10 passed text rehearsals and one [recorded call](outputs/voice/demo_call_transcript.md) that books a tasting | A call with a human voice. In ours, the prospect is a second computer voice |
| 3 Creative engine | [30 creatives](outputs/creatives) in 4 formats and 12 angles, [manifest](outputs/creatives/manifest.csv), two trap briefs [refused](outputs/creatives_rejected), learning loop | Real ad results. The ones here are invented |
| 4 Inbound asset | Live. Sign-up, email, double opt-in, sales task: 18 of 18 live checks pass | Mail reaches only our test inbox until a sending domain is verified |

The company lists and letters name real people, so they are not in this public repository. Reviewers get them as separate files and in the dashboard.

Tested live on 31 December with the reviewer login only: a changed weight gave a new ranking in 3 seconds, an approved letter was ready to download after 10 seconds, an approved email was held for missing consent, a new video ad took 39 seconds, and a new city took 1.5 minutes for 4 companies and 5.5 minutes for 20.

## Review it in the browser

| Tab | Try |
| --- | --- |
| Leads | Open a company: points, signals, quotes with source links. Pick a postcode to see the companies one delivery tour could reach. Change the scoring and watch the ranking move. Download the table |
| Approvals | Approve a letter and download it. Approve an email: it is held, because nobody has consented |
| Runs | Find companies in another German city, write outreach for a persona you describe yourself, or make one ad from your own hook. A hook with a claim we cannot prove is reworded, and the run says so |
| Creatives | 30 ads that passed and 2 that were refused, with the reason. Ads made by hand come first. "What the results say about the next 30 ads" shows the learning loop, on made-up click numbers |
| Pipeline | Open a lead and start a simulated call in the browser. You play the prospect |
| Calculator | The public page and its sign-ups on one screen. Type or slide the numbers, sign up with an invented company, and see the email, the permission and the sales task appear |

The reviewer login can start 10 runs, 50 rescores and 5 calls a day, and cannot replace the 30 finished ads.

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
- **The lock is in the database.** A trigger refuses to release a draft without an approval, an email or LinkedIn message without a confirmed opt-in, and anything to a company that objected. Editing approved text sends it back to draft, and an edited text is checked again before release.
- **The letter leads back.** Its QR code opens the calculator with the company's likely size filled in. A sign-up from it is linked to that company, and a confirmed permission releases the emails that were on hold.
- **One worker at a time.** A second one waits until the first has been silent for a minute, so a deploy or a laptop never runs a job twice.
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

Copy `.env.example` to `.env`. With `LOCAL_DB=1` set, only `LLM_MODEL`, `LLM_WRITER` and their keys are needed. For the full system fill in the rest, then run `scripts/migrate.py`, `scripts/engine_login.py`, `scripts/users.py`, `python -m engine.voice`, `scripts/render.py` (worker) and `scripts/deploy.py` (website) once each.

| Command (`python -m engine …`) | Does |
| --- | --- |
| `leads --city Regensburg --limit 20` | Finds, reads and scores companies in any German city |
| `rescore --city Nürnberg` | Applies a changed `scoring.yaml` without any web call |
| `outreach` | Drafts five steps for each of the top 10 |
| `creatives` | Makes the batch of 30. `--only ANGLE` makes one angle |
| `creatives --persona hr --angle rut --hook "…" --format static` | One brief in, one creative out |
| `creatives --learn` | Reads results, plans the next batch |
| `worker` | Runs what the dashboard requests, releases approved drafts, enriches sign-ups. Already running on Render |

A weekly run is scheduled in the database for Mondays 06:00 UTC. An interrupted run continues with `resume --run ID`.

## Scoring

Up to 60 points for fit and 40 for signals, standard values in [scoring.yaml](config/scoring.yaml). Weights saved in the dashboard win over that file. Each company in the dashboard shows its points line by line. A canteen costs 15 points, and an old signal counts half.

## How good is the data?

A separate AI agent, which had not built the list, compared 25 companies with their own pages: the top 10 and 15 drawn at random. Each correction was then confirmed on the source page.

| Checked on 31 December 2026 | Correct | What was wrong |
| --- | --- | --- |
| Named contact | 18 of 22 | One wrong person, three without a role |
| Address | 16 of 19 | Three had a postcode from a job ad, not the office's |
| First buying signal | 16 of 20 | "Without home office" was contradicted by some ads, so we no longer claim it |
| Website | 18 of 25 | Four led to a group or subsidiary page, three could not be opened |
| Belongs on the list | 19 of 25 | Four without an office nearby or listed twice, one owned by the state, one unclear |

Every error found is corrected, four companies were removed, and [corrections.yaml](config/corrections.yaml) keeps a rerun from bringing them back. The other 30 companies have not been checked this way, so expect similar errors there.

- 17 of 51 companies have no headcount, because no local figure is published. Others are estimates from company-wide totals, and the reason is stored next to each.
- 42 of 51 have a named contact, but many are recruiters or group-level executives. Of the 22 checked, 6 plausibly decide for the Nuremberg site. A recruiter earns fewer points than a decision-maker.
- 47 of 51 have a local address, 29 of them with a house number.
- A canteen is known for 9 of 51, and we never claim that a company has none.

## Tools

| Job | Used | Only proposed |
| --- | --- | --- |
| Orchestration | LangGraph, Python, Render | |
| Reading, writing, checks | Claude Opus 5.6 writes letters and ads, up to $10 a month. GPT-6 Luna reads websites and checks every text, and also writes once the limit is reached. The 30 ads shown are from before this change and by GPT-6 Luna; most Nuremberg websites were read by Claude. Set with `LLM_WRITER`, `CLAUDE_LIMIT_USD` and `LLM_MODEL` | |
| Company data | Federal job board interface, company websites, ddgs search | Paid search service |
| Database, login | Supabase | HubSpot or Pipedrive sync |
| Website, dashboard | Next.js on Vercel | |
| Voice | ElevenLabs agent in the browser, Claude Haiku 5.5 | German phone number |
| Creatives | Playwright, ffmpeg, edge-tts | Bella&Bona's own food photos, licensed voices |
| Email | Resend | Verified sending domain |
| Ads, letters, tastings | None. `creative_results.csv` is invented and marked MOCK DATA | LinkedIn, Meta, print service |

## What broke while building, and the fix

| Broke | Fix |
| --- | --- |
| Free web search refused after about 50 queries, so later companies had no website | The job board comes first, web searches are spent last, every page is cached, and a refused search is reported |
| The model invented figures and called a site closure an office move | Every fact needs a word-for-word quote that code finds on the page. Otherwise it stays "unknown" |
| A search with only spaces as the city overwrote part of the Nuremberg list | The database refuses a run without a city, with a test. The list was restored from the backup |
| A person could edit an approved letter and add a false claim | An edited text goes back to draft and through the same check |

## Known limits

- edge-tts uses an unofficial Microsoft endpoint. Swap it before commercial use.
- Vercel's free plan does not allow commercial use, and Supabase's free plan pauses after a quiet week.
- The city, scoring, outreach persona and single ads can be changed in the browser. Search phrases, facts and new signal types are files in `config/` and need a deploy.
- Free search refuses after about 50 queries, so a run searches the job board first and spends web searches last. When it refuses, the run says so and finds fewer companies.
- The legal rules here are our reading of public guidance. A German lawyer must confirm them.
