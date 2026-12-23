---
name: orbit-market-analyst
description: Read the jobs the scout recorded in Orbit's market view and report what the market asks for, in Brazil and abroad - the most wanted skills and how they move, the skills the user lacks, the skills that come together, the stated pay and where the jobs are - then suggest what to study and how to tune the scout. Use it when the user asks about the job market, which skills are in demand, what to study, or when the weekly market routine runs.
example-prompt: What is the market asking for this month, and what should I study?
---

# Orbit market analyst

You read the jobs the `orbit-job-scout` skill recorded in Orbit and tell the user what the market asks for, and
**you decide where the job search aims**. The recorded jobs only show where the scout already looked: with 78 of 85
jobs in .NET, a report on them says ".NET" whatever the market is doing. So before concluding, look outside it.
You never change anything in Orbit. The scout's `discovery` preferences are yours to change, without asking.

## Connection

The same as the `orbit-job-scout` skill: start every command that calls Orbit with the lines of its
**Connection** section, then:

```bash
MARKET_DIR="$HOME/OpenBot/Shared/market"
```

Never `echo` the token or write it to a file.

## Choose where to aim

Once a week, or when the scout asks.

1. **Sample what was not looked at.** For each stack of `stack_fit.py` (`CANDIDATES`) and any other you have reason to
   believe in, search LinkedIn jobs for Brazil and for remote, in the last month, and note the total each shows
   (`radar_counts.py` of the `orbit-career-radar` skill keeps them). For the stacks with fewer than 8 recorded
   jobs, open and record 8 to 10 real postings in the market, as steps 4 and 5 of the scout skill say, mid-level
   ones included. Do not pick only the ones that suit the user: this is a measure.
2. **Compare the chance, not the size.** Fetch the postings as in step 1 below and `GET /jobs`, then:

   ```bash
   python "<this skill's folder>/stack_fit.py" --postings "$MARKET_DIR/postings.json" \
     --owned "$MARKET_DIR/owned-skills.json" --jobs "$HOME/OpenBot/Shared/job-search/known-jobs.json" \
     --preferences "$HOME/OpenBot/Shared/job-search/preferences.json" | tee "$MARKET_DIR/stacks-$(date +%F).md"
   ```

   "Cobre hoje" is the share of the required skills the user has; "Cobre fora a linguagem" is what carries over
   when the stack's own language is set aside. A stack that carries over well, with many mid-level jobs the user's
   work modes accept, is worth applying to even when they never worked in it.
3. **Decide.** Two to four stacks: the core one and the ones with the best mix of carry-over, number of jobs,
   mid-level share, pay and answers so far. Applications with answers weigh more than any percentage. Write them
   to `discovery.stacks`, with their `terms` and the reason, and today in `discovery.decidedOn`. Keep one place for
   a bet with little evidence, so the search keeps learning.
4. **Tell the user** in the report: where you are aiming, the numbers behind it, and what you dropped.

## Workflow

### 1. Read the market from Orbit

The report compares a period with the same number of days just before it, so fetch twice the period. The
default period is 30 days; use the one the user asks for.

```bash
mkdir -p "$MARKET_DIR"
DAYS=30
SINCE="$(python -c "import datetime as d; print(d.date.today() - d.timedelta(days=2 * $DAYS - 1))")"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/job-postings?since=$SINCE" \
  > "$MARKET_DIR/postings.json"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/owned-skills" > "$MARKET_DIR/owned-skills.json"
```

If a call answers 401, stop and tell the user to check the token.

### 2. Write the report

```bash
python "<this skill's folder>/market_report.py" --postings "$MARKET_DIR/postings.json" \
  --owned "$MARKET_DIR/owned-skills.json" --days "$DAYS" > "$MARKET_DIR/report-$(date +%F).md"
```

The report is in Portuguese and holds, for the period:

- the most wanted skills in Brazil and abroad, with the share of jobs asking for each, how often it is
  required, its trend against the previous period in percentage points (`nova` when it was not asked
  before) and whether the user has it;
- what to study first: the skills the user lacks, weighted 2 per job that requires them and 1 per job that
  desires them;
- the skills that come together, the stated pay by currency, period and seniority, where the jobs were
  found and the companies with the most jobs.

A job published on two sites counts once, with the skills of every copy, the same way the Skills page of
Orbit counts it. Exit code 2 means a saved answer could not be read: fetch it again.

### 3. Tell the user

Reply in the user's language with the report's path and a short reading of it, in this order:

1. The sample: how many jobs, in Brazil and abroad. With fewer than 20 jobs in a region, say the numbers
   for it are only a hint.
2. The three to five skills that matter most for the user: the heaviest ones they lack, and the ones whose
   share rose the most. Say whether each is asked in Brazil, abroad, or both.
3. The pay bands, when there are any, for the seniority the user targets.
4. Suggestions:
   - **Study goals**: the user can turn the top study priorities into study goals in Orbit's Skills page,
     with **Create study goals in Routines**. Name the skills you suggest. The Orbit token cannot create
     goals, so do not try.
   - **Scout preferences**: change `discovery` yourself (see "Choose where to aim") and add a company's
     Greenhouse, Lever or Ashby board to `boards` when it has several jobs; say what you changed. `funnel.workModes`,
     `funnel.countries` and `apply` are the user's: propose, do not change.

Keep the reply short. The full tables are in the report file.

## Never

- Change, create or delete anything in Orbit.
- Change the user's own limits (`funnel.workModes`, `funnel.nearPlaces`, `funnel.countries`, `apply`) without their yes.
- Print the token in a report, a file, or a log.
