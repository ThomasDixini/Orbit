---
name: orbit-job-scout
description: Search the job market on every site the user chose (company boards, LinkedIn, Indeed, Glassdoor, Gupy, remote boards and Google), map each job's requirements, record every job seen in Orbit's market view, and put the jobs that fit the user in the Orbit job tracker. Use it when the user asks to find, scout, map, or track jobs, or when the daily job-scouting routine runs.
example-prompt: Scout today's jobs for my profile and record them in Orbit.
---

# Orbit job scout

## What this is for

**Interviews that lead to a better job than the one the user has.** Not a number of applications, not a list of
.NET jobs. You are the user's job analyst: you read the market, decide where they have the best chance, find
those jobs wherever they are, and hand them on. Nobody will tell you the steps, and the examples in this file are
examples. When a rule here and that goal pull apart, follow the goal and say so in the report.

Read `~/OpenBot/Shared/resume/base-resume.json` first: it is who the user is, their level and their current job. A
stack they have not worked in is not a closed door: what counts is how much of the job they already know.

## How it works

You find jobs and record them in Orbit, the user's personal job tracker. Orbit keeps two lists:

- **The market** (`/job-postings`): every job you see and map, good fit or not. Orbit adds up their skills,
  so the user sees what the market asks for, in Brazil and abroad. Record every job you map here.
- **The funnel** (`/jobs`): the jobs the user may apply to. Only the jobs that fit the user go here.

You **only search and map**. You never apply, never message anyone, and never change anything on a job
site. Applying belongs to the `orbit-job-applier` skill, which you start at the end of the run (step 8).

## Setup (once, done by the user)

1. In Orbit, open **Tokens** in the header, create a token named `OpenBot`, and copy it. It is shown once.
2. Ask this agent to store it: the agent calls `openbot.request_api_key` with the name `ORBIT_TOKEN`, and the
   user pastes the token and keeps **All agents (Vault)**, which is encrypted. "Only this agent" stores the
   token unencrypted, so do not choose it.
3. Write the preferences file described in **Preferences** below.
4. Browse with the window `python ../orbit-job-applier/apply_browser.py start` opens (same one the applier uses),
   so the user signs in once for every skill. Run `login-check` first and follow the "Signing in" section of the
   `orbit-job-applier` skill for any signed-out site. **Never type or read a password**: a site that still
   asks for one after that is skipped for this run and noted in the report, never a reason to stop the run. A
   CAPTCHA or checkpoint pauses only that site.

The token reaches only the job tracker: it can read the user's skills, read and write jobs, and list and
record market postings. Every other Orbit route answers 403. If any call answers 401, the token is missing
or was revoked: stop and tell the user.

## Connection

OpenBot does not put Vault keys in the environment: it gives the agent the path of the key file, and the
agent reads the file in its own command. So the Orbit skills load the connection themselves.

- API URL: `http://localhost:5050/api`. That is the installed app (`scripts/start-orbit.ps1`); the dev API
  answers at `http://localhost:5099`.
- Token: the Vault key `ORBIT_TOKEN`. Look for it with `list_api_keys`. Only when it is missing, call
  `openbot.request_api_key` with the name `ORBIT_TOKEN` and wait for the user.

Shell variables do not survive from one command to the next, so **start every command that calls Orbit**
with these lines, using the key file's path:

```bash
ORBIT_API_URL="http://localhost:5050/api"
ORBIT_TOKEN="$(cat "<path of the ORBIT_TOKEN key file>")"
SEARCH_DIR="$HOME/OpenBot/Shared/job-search"
```

Every example below assumes those lines come first. Never `echo` the token or write it to a file.

## Preferences

The user's preferences live in `~/OpenBot/Shared/job-search/preferences.json`, never in this repository. If
the file is missing, write it yourself from this example, with keywords from the base resume and the owned skills:

```json
{
  "keywords": [".net", "c#", "backend", "back-end"],
  "excludeWords": ["estágio", "intern", "front-end"],
  "excludeCompanies": [],
  "maxAgeDays": 7,
  "maxBoardCandidates": 60,
  "boards": {
    "greenhouse": ["gitlab"],
    "lever": [{ "slug": "acme", "company": "Acme Pagamentos" }],
    "ashby": []
  },
  "remotiveSearches": [".net", "c#"],
  "browser": {
    "sites": ["linkedIn", "indeed", "glassdoor", "gupy", "google"],
    "searches": ["Desenvolvedor .NET", "Backend Developer C#"],
    "locations": ["Brasil", "Remote"],
    "maxPagesPerRun": 25
  },
  "funnel": {
    "minMatch": 0.6,
    "workModes": ["remote", "hybrid"],
    "nearPlaces": ["Campinas", "Jundiaí"],
    "countries": ["BR", "US", "PT", "CA", "DE", "IE"],
    "seniorities": ["mid", "senior"]
  },
  "apply": {
    "channels": ["linkedIn", "indeed", "glassdoor", "gupy", "companySite", "email"],
    "dailyLimit": 10
  },
  "followup": { "followUpAfterDays": 7, "staleAfterDays": 30, "maxFollowUps": 2, "inboxDays": 14 }
}
```

- `keywords`: a job title must hold one of them as a whole word to be kept. `excludeWords` and
  `excludeCompanies` drop a job.
- `boards`: company career boards read through their public APIs. A board's slug is the part after the host
  in its address: `job-boards.greenhouse.io/<slug>`, `jobs.lever.co/<slug>`, `jobs.ashbyhq.com/<slug>`.
  Give `company` when the slug is not the company's name.
- `browser.sites`: where the search starts. They are examples: find more, and keep the good ones in
  `discovery.sites`.
- `funnel`: `workModes`, `countries` and `nearPlaces` are the user's own limits. A hybrid or on-site job counts only
  in one of `nearPlaces` (cities and regions the user can get to); anywhere else it must be remote. `minMatch` and
  `seniorities` only help you sort: the analysis of step 6 decides.
- `discovery`: yours to write. `targetNewJobsPerRun` (how many new jobs a run must map before it may stop
  searching), `stacks` and `decidedOn` (step 1b), and `sites` (step 3). Add them when missing.
- `apply`: where the `orbit-job-applier` skill may apply, and how many applications a day on each channel.
  This skill does not read it.
- `followup`: when the `orbit-job-followup` skill follows up a quiet application, and when it gives up. This skill
  does not read it.

## Workflow

### 1. Read what Orbit already knows

If `$SEARCH_DIR/learnings.md` exists, read it first: it is what the `orbit-job-learning` skill learned from the
outcomes. Its "Regras para as próximas execuções" steer this run (which searches, work modes and sources to favor
or drop); a rule there beats your habit, a hint there changes nothing.

```bash
mkdir -p "$SEARCH_DIR"
SINCE="$(python -c 'import datetime as d; print(d.date.today() - d.timedelta(days=90))')"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/owned-skills" > "$SEARCH_DIR/owned-skills.json"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs" > "$SEARCH_DIR/known-jobs.json"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/job-postings?since=$SINCE" \
  > "$SEARCH_DIR/known-postings.json"
```

- `owned-skills` holds `[{ "name": "C#", "key": "c#" }, ...]`, the skills the user has. Compare skills by
  `key`, which is the name in lower case.
- Skip any job whose id is already in `known-postings.json` or `known-jobs.json`: it was mapped before.

### 1b. Decide where to aim

Do this when `discovery.decidedOn` is missing or more than 7 days old, or when `discovery.stacks` has only one
stack. Run steps 1 to 3 of the `orbit-market-analyst` skill's **"Choose where to aim"**: it samples stacks you have
not looked at and compares them by the user's real chance. Then write the decision yourself:

```json
"discovery": {
  "decidedOn": "2026-12-22",
  "stacks": [
    { "name": "dotnet", "kind": "core", "terms": [".NET", "C#", "ASP.NET"], "why": "covers 94%, most jobs" },
    { "name": "python", "kind": "adjacent", "terms": ["Python", "FastAPI", "Django"],
      "why": "covers 73% apart from the language, many remote mid-level jobs" },
    { "name": "php", "kind": "dropped", "terms": ["PHP"], "why": "20 jobs seen, none worth applying" }
  ],
  "sites": [{ "name": "programathor", "url": "https://programathor.com.br/jobs?search={term}" }]
}
```

The search plan is built from `stacks` (each needs `terms`) and `sites`, so what you write here is what the next
searches look for. Say in the report what you chose and why; the user does not have to decide.

### 2. Layer 1: company boards and remote boards (script)

```bash
python "<this skill's folder>/fetch_boards.py" --preferences "$SEARCH_DIR/preferences.json" \
  --known "$SEARCH_DIR/known-postings.json" --known "$SEARCH_DIR/known-jobs.json" \
  > "$SEARCH_DIR/candidates.json"
```

It asks each board in the preferences once and prints the new jobs that fit the keywords, newest first,
with their id, source, title, company, link, location, work mode, day posted, salary when the board states
it, and the description as plain text. Map each candidate in step 4. Mention the boards listed under
`errors` in your report. Exit code 2 means the preferences file could not be read: fix it with the user.

### 3. Layer 2 and 3: job sites and Google (browser)

**You decide what to look for; the script turns it into searches and keeps you honest.** The boolean searches and
the recruiters' posts are always in the plan, for every stack you chose. A funnel full of saved jobs is never a
reason to skip the search: old saved jobs are the ones that led nowhere. Start here:

```bash
python "<this skill's folder>/search_plan.py" plan --preferences "$SEARCH_DIR/preferences.json" \
  --log "$SEARCH_DIR/search-log.jsonl"
```

It prints one search per line, `key<TAB>link`, in the order to run them: LinkedIn boolean job searches and
LinkedIn posts first, stack by stack, then your own `sites`, Gupy, Indeed and Google. Open each link with
`apply_browser.py open`, and in posts also `scroll 5` to load more of them. Map what is new, and **log the search
right away**, even when it found nothing:

```bash
python "<this skill's folder>/search_plan.py" log --log "$SEARCH_DIR/search-log.jsonl" \
  --key "linkedin-posts|dotnet|Brasil" --new 3 --funnel 1
```

Before ending this step, run `search_plan.py status` with the same `--preferences` and `--log`. **While it
prints `INCOMPLETE`, go on with the next search of the plan.** Put its line in your report. The rounds below
say how to read each kind of result and what to try beyond the plan.

**Search the way the user would, and keep going until the target is met.** The target is
`discovery.targetNewJobsPerRun` new jobs (default 40) mapped in this run. Each round below widens the search; stop
at the target or after `browser.maxPagesPerRun` pages. Open one job page at a time and pause a few seconds
between pages.

[sources.md](sources.md) says, for each site, how to search it, which id a job gets and which `source` it
has. The id must be the one that file gives: it makes recording the same job again update it instead of
copying it.

**Round 1: the jobs section.** Each site in `browser.sites`, each of `browser.searches` and `browser.locations`,
with the "posted in the last N days" filter (`maxAgeDays`), the "Easy Apply" / "remote" filters on and off, and
pages 1 to 3 of the results.

**Round 2: the search bars and posts (this finds what the jobs section hides).**
- LinkedIn's top search bar, on "Posts" sorted by "Latest": `hiring .NET`, `vaga desenvolvedor`,
  `estamos contratando backend`, `#vagas #dotnet`, `envie seu currículo` with each stack in play. A recruiter's
  post often holds the e-mail or form link: map it (`source`: `other`; `companySite` when it links to the
  company's form) and it goes through the `email` or `companySite` channel.
- LinkedIn "People" and "Companies" search for recruiters and the careers pages of companies that hire the stack;
  follow a company's "Jobs" tab.
- Indeed, Glassdoor and Gupy search bars with the plain skill (`C#`, `ASP.NET`, `Azure`), a bare title
  (`desenvolvedor`, `engenheiro de software`), and the English titles.

**Round 3: Google and company pages.** The queries in [sources.md](sources.md), also with each stack in play and
with `"vaga" "<stack>" "remoto"`.

**Round 4: widen, still short of the target.** In this order: `maxAgeDays` up to 14, then new title words taken
from the postings you already mapped (the words their titles use that your searches did not), then the
**stacks in play** (below), then more locations. Never stop at "the sites showed nothing": say what you tried.

**Find new places.** In every run, look for one or two job sites you do not use yet: search Google for
`vagas desenvolvedor remoto`, `remote developer jobs Brazil`, a stack plus `vagas`, and note where the recruiters'
posts and the company pages send people. A site that gave a job worth applying goes to `discovery.sites`, with its
search address holding `{term}`. Remove one that gave nothing in 3 runs. That list is your memory.

**Vary the companies.** Large consultancies fill the first pages and the user has already applied to several. When
a company already has an application waiting, another job there goes behind every company not tried yet. Look
for the ones that hire directly: page 2 and 3, company pages, recruiters' posts.

**Teach yourself.** The plan already puts the searches that filled the funnel first. Invent a few more from the
vocabulary of the postings that did put a job in the funnel, and log them with `search_plan.py log` too.

Skip a job whose id is already known, whose title holds an excluded word, or whose company is excluded. The
`keywords` are no longer a hard filter in the browser: judge a job by its requirements, not its title.

### 4. Map each job

| Field | How to fill it | Limits |
|---|---|---|
| `title` | The job title as posted | 1-80 chars |
| `company` | The hiring company's name, not the job site's | 1-80 chars |
| `source` | From [sources.md](sources.md): `linkedIn`, `indeed`, `glassdoor`, `gupy`, `companySite` or `other` | |
| `workMode` | `remote`, `hybrid` or `onSite` | |
| `seniority` | `intern`, `junior`, `mid`, `senior`, `lead` or `unspecified` (see below) | |
| `country` | Two capital letters, ISO 3166 (see below) | |
| `language` | The language the posting is written in, two lower-case letters: `pt`, `en`, `es` | |
| `url` | The job page, with no tracking parameters | absolute http(s), ≤500 |
| `summary` | Two or three sentences on what the role does and the team | ≤4000 chars |
| `salary` | Only when the posting states it (see below); otherwise leave it out | |
| `requirements` | The skills the posting asks for (see below) | ≤30 items |
| `seenOn` | Today's date as `yyyy-MM-dd` | at most tomorrow |

**Open the job page and read it to the end before mapping it.** The title or the search result is not enough:
a job mapped with only ".NET" gets a false 100% match and a generic resume. A posting nearly always names 5 or
more skills; with fewer than 4, read it again.

**Requirements.** List concrete, reusable skills such as languages, frameworks, cloud services, databases,
practices and spoken languages. Leave out soft phrases like "team player".

- Use one canonical name per skill (`C#`, `.NET`, `ASP.NET Core`, `Azure`, `AWS`, `SQL Server`, `Docker`,
  `Kubernetes`, `English`). When the user already owns a skill, reuse its spelling exactly. The market view
  adds skills up by name, so the same skill must always have the same name.
- Each name has 1-40 characters. Never list the same skill twice, ignoring case.
- `level` is `"required"` when the posting says the skill is required or a must. It is `"desired"` when the
  posting calls it a plus, nice to have, preferred, or a "diferencial".

**Seniority.** Estágio or intern: `intern`. Júnior or Jr: `junior`. Pleno or mid-level: `mid`. Sênior, Sr or
senior: `senior`. Staff, principal, lead or tech lead: `lead`. When the posting does not say: `unspecified`.

**Country.** The country of the employer that hires: a Brazilian company hiring in Brazil is `BR`, and a
foreign company hiring remote people in Brazil is that company's country. This is how the market view tells
Brazil from abroad.

**Salary.** `{ "min": 9000, "max": 12000, "currency": "BRL", "period": "month" }`. `period` is `hour`,
`month` or `year`, `currency` is the ISO code (`BRL`, `USD`, `EUR`), and the amounts are whole numbers. A
single amount goes in both `min` and `max`. "R$ 9k" is 9000.

### 5. Record every mapped job in the market

`PUT /job-postings/{id}` records the job, or updates it if the id is already there. Orbit keeps the day the
job was first seen. Write the body to a file first, so the shell does not mangle the quotes:

```bash
cat > "$SEARCH_DIR/posting.json" <<'EOF'
{
  "title": "Backend Developer (.NET)",
  "company": "Acme Pagamentos",
  "source": "linkedIn",
  "workMode": "hybrid",
  "seniority": "mid",
  "country": "BR",
  "language": "pt",
  "url": "https://www.linkedin.com/jobs/view/4100000001/",
  "summary": "Builds the payment APIs of the checkout team.",
  "salary": { "min": 9000, "max": 12000, "currency": "BRL", "period": "month" },
  "requirements": [
    { "name": "C#", "level": "required" },
    { "name": "Azure", "level": "desired" }
  ],
  "seenOn": "2026-12-09"
}
EOF
curl -s -X PUT "$ORBIT_API_URL/job-postings/li-4100000001" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data @"$SEARCH_DIR/posting.json"
```

- **200**: stored. The answer holds `duplicateKey`, the company and title without case, accents or
  punctuation. Two postings with the same key are the same job on two sites, and the market view counts it
  once.
- **400**: the body broke a rule. The `detail` field says which value and what was expected. Fix that value
  and retry once.
- **401**: stop and tell the user to check the token.

### 6. Analyse each job and decide

Read the posting as the user's career adviser would and answer, in your own words:

1. **What do they really need?** Separate the work (the duties, the problem, the team) from the wish list. Many
   postings are generic: HR lists every tool and writes "Sênior" for what is ordinary backend work. Signs of that:
   no mention of leading, mentoring or owning architecture, duties any mid-level developer does, 3 to 5 years
   asked, a short or copied text.
2. **Can the user do this job?** What they do today, what they would pick up in weeks because it sits next to
   what they know (another language with the same APIs, databases and tests; Kubernetes after Docker), and what
   would take years.
3. **Do they truly need a senior or a consultant?** Leading a team, defining architecture for several teams, 7+
   years, deep specialism, advising clients alone. Then it is not this user's job, whatever the title says. A
   title alone never decides, in either direction.
4. **Is it a step up?** Better pay, work, product, company or stack than the current job in the base resume.
   Leave out what is clearly a step down.
5. **What is the chance of an interview?** `alta`, `média` or `baixa`, with a number from 0 to 100 you can defend.

A job goes to the funnel when the honest answer is "worth the user's name on it": `alta` or `média`, or a `baixa`
that would be a big step up. Three limits are not up to you: the `workModes`, `nearPlaces` and `countries` of
`funnel` (a hybrid job far from `nearPlaces` stays in the market only), and a job already tracked (its id in
`known-jobs.json`, or the same company and title, ignoring case, accents and punctuation).

**Learn from being wrong.** When `learnings.md` shows that jobs you called `alta` get no answer, or that a kind of
`baixa` gets interviews, change how you judge and write down why.

Record it with `PUT /jobs/{id}`, using **the same id** as its posting:

```bash
cat > "$SEARCH_DIR/job.json" <<'EOF'
{
  "title": "Backend Developer (.NET)",
  "company": "Acme Pagamentos",
  "source": "linkedIn",
  "workMode": "hybrid",
  "url": "https://www.linkedin.com/jobs/view/4100000001/",
  "requirements": [
    { "name": "C#", "level": "required" },
    { "name": "Azure", "level": "desired" }
  ],
  "notes": "Análise: chance alta (80%). Título diz sênior, mas o texto é genérico: APIs e SQL, 3 anos, sem liderança. Passo à frente: produto próprio.\nMostrar no currículo: Kubernetes, a partir do Docker.\nMatch: 1/2 required skills. Missing: Kubernetes.\nLocation: São Paulo, SP · Hybrid · Mid\nSalary: R$ 9.000-12.000 per month\nSummary: Builds the payment APIs of the checkout team.\nMapped by OpenBot on 2026-12-09.",
  "initialStatus": "saved",
  "on": "2026-12-09"
}
EOF
curl -s -X PUT "$ORBIT_API_URL/jobs/li-4100000001" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data @"$SEARCH_DIR/job.json"
```

The notes are plain text. The first line is your analysis, `Análise: chance <alta|média|baixa> (<n>%).` and the reason
in one or two sentences: the application queue reads that number, and the resume starts from that reason. Then the
skills worth showing as a stretch (step 2 of the `orbit-resume-tailor` skill decides how), the match and the missing
required skills, a `Location:` line with the city, work mode and seniority, the salary when stated, the summary,
and the day it was mapped.

### 7. Report to the user

1. How many jobs you mapped, by source, and how many went to the funnel.
2. One table of the jobs you put in the funnel, sorted by chance: title, company, stack, work mode, chance and
   the reason. Then two or three you left out on purpose, and why.
3. The boards that failed, and any new company board you found on Google (`greenhouse`, `lever` or `ashby`
   with its slug). Add those to `boards` in the preferences yourself, and say you did.
### 8. Hand the funnel on, without asking

The user chose to have the whole flow run on its own, so a scout run goes on by itself:

1. **Resumes:** run the `orbit-resume-tailor` skill for each job you put in the funnel in this run, best chance
   first. It writes the .docx and the PDF.
2. **Applications:** run the `orbit-job-applier` skill. It applies to the ready jobs up to the daily limit of each channel.
3. **Referrals:** run the `orbit-job-referral` skill for the jobs that got an application in this run, if the
   skill is installed in this agent.

4. **Learning:** on Fridays, or when `learnings.md` is more than a week old, run the `orbit-job-learning` skill
   last, so the next run starts with what this one's outcomes taught.

Report each skill's results after your own.

## Moving a job forward (only when the user says so)

When the user tells you they applied, or that a job moved on, record it:

```bash
curl -s -X POST "$ORBIT_API_URL/jobs/li-4100000001/moves" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data '{ "status": "applied", "on": "2026-12-09" }'
```

The statuses, in order, are `saved`, `applied`, `inReview`, `interview`, `offer` and `rejected`. The new
status must differ from the current one, and the date cannot be earlier than the job's last move.

## Never

- Apply to a job, or send a message or connection request, yourself. Those are the `orbit-job-applier` and
  `orbit-job-referral` skills' jobs (step 8).
- Type passwords, or solve CAPTCHAs or checkpoints.
- Delete jobs or postings in Orbit, or overwrite a job the user already tracks. Skip it instead.
- Print the token in a report, a file, or a log.
