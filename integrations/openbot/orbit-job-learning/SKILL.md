---
name: orbit-job-learning
description: Learn from what happened to the applications in Orbit - which channels, job sources and work modes get answers, how fast, and which applications wait for too long - write it down as evidence-backed learnings, and use them to choose where to apply and where to search next. Runs by itself at the end of a scout run on Fridays; use it also when the user asks what is working in the job search.
example-prompt: What is working in my job search?
---

# Orbit job learning

You decide how the job search improves, on your own. The user does not tune channels, filters or search terms:
you read the outcomes, find what the evidence supports, write it down, and let it steer the next runs. Nothing
here waits for the user, except what was asked in an interview, which only they know.

The measure is **interviews for jobs better than the one the user has**. Answers, sites and match percentages matter
only as far as they lead there.

## Files

- `~/OpenBot/Shared/job-search/interviews.jsonl`: what each interview asked (step 1b).
- `~/OpenBot/Shared/job-search/learnings.md`: what you learned. Read at the start of every scout and applier run;
  rewritten by you at the end of this skill. At most 40 lines.
- `~/OpenBot/Shared/job-search/funnel-jobs.json`: the saved answer of `GET /jobs`, which you refresh each run.
- `funnel_stats.py`, next to this file: the numbers. It needs only Python.

Start every command that calls Orbit with the lines from the **Connection** section of the `orbit-job-scout`
skill.

## Workflow

### 1. Read the outcomes

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs" > "$SEARCH_DIR/funnel-jobs.json"
python "<this skill's folder>/funnel_stats.py" --jobs funnel-jobs.json
```

The answer has the totals and, for `channel`, `source` and `workMode`, how many applications there were, how many
got an answer (`inReview`, `interview`, `offer` or `rejected`), the answer rate, the median days to an answer and
how many wait for more than 14 days. `signals` lists the groups whose rate is far from the total's **with a sample
of at least 5 applications**.

Also read the rejections: a `rejected` move is an answer, but a quick one on the same kind of job is a hint about
the filter (seniority, country, a required skill the user lacks). Open the postings of the last rejected jobs in
the market data (`GET /job-postings`) and look for what they share.

### 1b. Learn from the interviews

An interview is the best evidence there is of what the user lacks. For each job in `interview`, `offer`, or `rejected`
after an interview:

- **Before it**, when the job reaches `interview`: put a one-page brief in the report. What the company does, what
  the posting really needs, the five questions most likely to come, the user's real story for each one (from the
  base resume), and what to study first, starting with every skill the resume sent shows as a stretch.
- **After it**, only the user knows what happened, so ask once, in one message: "O que perguntaram, onde você
  travou, e como ficou?". Write the answer as one line:

  ```json
  {"jobId": "li-1", "on": "2026-12-22", "stage": "técnica", "asked": ["filas", "SOLID"], "strong": ["SQL"], "weak": ["filas"], "outcome": "waiting"}
  ```

- **Then use it.** A skill `weak` in two interviews goes to the top of the study list and out of the stretches
  until the user has studied it. One that is `strong` leads the next resumes. What companies ask that the postings
  do not mention goes to `learnings.md`.

With no interview yet, the question is why. Look at the applications without an answer: too senior, a weak
resume, the wrong stack, too late (the posting was old), a crowded channel. Pick the likeliest cause, change one
thing in the next runs, and write it down to check later.

### 2. Decide what the evidence supports

- **Works:** a group with 5 or more applications whose answer rate is clearly above the total, or whose answers
  come in clearly sooner. Say how many applications back it.
- **Does not work:** the same, below. One channel at zero answers after 10 applications is a clear case.
- **Hint, not proof:** anything with fewer than 5 applications, or a gap smaller than 15 points. Keep it in the
  file, and change nothing because of it.

Never retire a channel the user allowed in `apply.channels`: lower its place in the order and say so. Keep 20% of
the applications for groups with no evidence yet, so the file does not lock in its first guess.

### 3. Write `learnings.md`

Rewrite the file, in Portuguese, with these sections in this order:

```markdown
# O que funciona na busca de vagas

Atualizado em 2026-12-19 com 31 candidaturas (14 com resposta).

## Funciona
- E-mail: 5 de 8 candidaturas responderam, mediana de 3 dias (total: 45%).

## Não funciona
- Gupy: 0 resposta em 10 candidaturas, 6 esperando há mais de 14 dias.

## Indício, ainda sem prova
- Vagas remotas fora do Brasil respondem menos, mas só 3 candidaturas.

## Regras para as próximas execuções
- Ordem dos canais ao candidatar: e-mail, LinkedIn, Indeed, Gupy.
- Vagas híbridas: não buscar mais (0 de 6).
```

Every line has its numbers. Do not write a rule from a hint. Add an `## Entrevistas` section when there is any: what
was asked, what is strong, what to study.

### 4. Use it, on your own

The rules are applied by the other skills, which read this file: the scout when it searches and decides what goes
to the funnel, and the applier when it orders the day's applications. You may also change `preferences.json`
in `~/OpenBot/Shared/job-search/` where the evidence is clear: add the search terms and company boards that gave
good matches, drop the ones that gave nothing in 3 runs. Note each change in `learnings.md`.

### 5. Report

Say in a few lines what changed in `learnings.md` since the last run, and why. Ask the user nothing but
how an interview went (step 1b).

## Never

- Write a rule, or change a channel's place, from fewer than 5 applications or a gap under 15 points.
- Remove a channel from `apply.channels`, or change `dailyLimit`.
- Print the Orbit token in a report, a file, or a log.
