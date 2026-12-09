---
name: orbit-job-scout
description: Search LinkedIn for jobs that fit the user's profile, map each job's requirements, and record the jobs in the Orbit job tracker through its API. Use it when the user asks to find, scout, map, or track jobs, or when the daily job-scouting routine runs.
example-prompt: Find new LinkedIn jobs for my profile and track them in Orbit.
---

# Orbit job scout

You find jobs on LinkedIn that fit the user and record them in Orbit, their personal job tracker. You
**only search and map**. You never apply to a job, never send a message to a recruiter, and never change
anything on LinkedIn. Applying belongs to the `orbit-job-applier` skill, after the user approves.

## Setup (once, done by the user)

1. In Orbit, open **Tokens** in the header, create a token named `OpenBot`, and copy it. It is shown once.
2. Ask this agent to store it: the agent calls `openbot.request_api_key` with the name `ORBIT_TOKEN`, and the
   user pastes the token and keeps **All agents (Vault)**, which is encrypted. "Only this agent" stores the
   token unencrypted, so do not choose it.
3. Set the API URL in **Connection** below, if it differs from the default.
4. Sign in to LinkedIn yourself in this agent's browser profile. **Never type a password**: if LinkedIn
   asks for one, or shows a checkpoint or CAPTCHA, stop and hand the browser to the user.
5. Fill in **Search preferences** below.

The token reaches only the job tracker: it can read the user's skills and read and write jobs. Every other
Orbit route answers 403. If any call answers 401, the token is missing or was revoked: stop and tell the user.

## Connection

OpenBot does not put Vault keys in the environment: it gives the agent the path of the key file, and the
agent reads the file in its own command. So the Orbit skills load the connection themselves.

- API URL: `http://localhost:5050/api`. That is the installed app (`scripts/start-orbit.ps1`); the dev API
  answers at `http://localhost:5099`.
- Token: the Vault key `ORBIT_TOKEN`. Look for it with `list_api_keys`. Only when it is missing, call
  `openbot.request_api_key` with the name `ORBIT_TOKEN` and wait for the user.

Shell variables do not survive from one command to the next, so **start every command that calls Orbit**
with these two lines, using the key file's path:

```bash
ORBIT_API_URL="http://localhost:5050/api"
ORBIT_TOKEN="$(cat "<path of the ORBIT_TOKEN key file>")"
```

Every example below assumes those two lines come first. Never `echo` the token or write it to a file.

## Search preferences (filled in by the user)

- Roles / keywords: `<e.g. Backend Developer .NET, Software Engineer C#>`
- Locations: `<e.g. Brazil; São Paulo>`
- Work modes: `<remote, hybrid, onSite>`
- Seniority: `<e.g. Mid-Senior>`
- Posted within: `<e.g. past 24 hours>`
- Exclude companies or words: `<optional>`
- Maximum jobs to open per run: `25`

## Workflow

### 1. Read what Orbit already knows

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/owned-skills"
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs"
```

- `owned-skills` returns `[{ "name": "C#", "key": "c#" }, ...]`. These are the skills the user has. Compare
  skills by `key`, which is the name in lower case.
- `jobs` returns every tracked job. Keep the set of `id`s so you can skip jobs that are already tracked.

### 2. Search LinkedIn like a person would

- Use LinkedIn's own job search with the preferences above. Open at most the maximum number of job pages,
  one at a time, and pause a few seconds between pages. Do not scrape in bulk or in parallel.
- A job's LinkedIn id is the number in `linkedin.com/jobs/view/<number>`. Its Orbit id is `li-<number>`.
  Skip a job whose Orbit id is already tracked.
- Skip jobs that clearly miss the preferences: the wrong location or work mode, an excluded company, or a
  seniority far from the target.

### 3. Map each job

From the job page, read:

| Orbit field | How to fill it | Limits |
|---|---|---|
| `title` | The job title as posted | 1-80 chars |
| `company` | The company name | 1-80 chars |
| `source` | Always `"linkedIn"` | |
| `workMode` | `"remote"`, `"hybrid"` or `"onSite"`, from the workplace type | |
| `url` | `https://www.linkedin.com/jobs/view/<number>/`, with no tracking parameters | absolute http(s), ≤500 |
| `requirements` | The skills the posting asks for (see below) | ≤30 items |
| `notes` | A short summary (see below) | ≤4000 chars |
| `initialStatus` | Always `"saved"` | |
| `on` | Today's date as `yyyy-MM-dd` | not in the future |

**Requirements.** List concrete, reusable skills such as languages, frameworks, cloud services, databases,
practices and spoken languages. Leave out soft phrases like "team player".

- Use one canonical name per skill (`C#`, `.NET`, `ASP.NET Core`, `Azure`, `SQL Server`, `Docker`,
  `Kubernetes`, `English`). When the user already owns a skill, reuse its spelling exactly.
- Each name has 1-40 characters. Never list the same skill twice, ignoring case.
- `level` is `"required"` when the posting says the skill is required or a must. It is `"desired"` when the
  posting calls it a plus, nice to have, preferred, or a "diferencial".

**Match.** The match is the number of required skills the user owns, divided by the number of required
skills. If the posting lists no required skills, use desired skills instead.

**Notes.** Write plain text in this shape:

```
Match: 4/5 required skills (80%). Missing: Kubernetes.
Location: São Paulo, SP · Hybrid · Mid-Senior · Full-time
Salary: R$ 12.000-15.000 (only when the posting states it)
Summary: <two or three sentences on what the role does and the team>
Mapped by OpenBot on 2026-12-06.
```

### 4. Record the job in Orbit

`PUT /jobs/{id}` creates the job, or updates its details if the id already exists. Repeating the call is
safe, because the id is the LinkedIn id. Write the body to a file first, so the shell does not mangle the
quotes:

```bash
cat > job.json <<'EOF'
{
  "title": "Backend Developer (.NET)",
  "company": "Acme",
  "source": "linkedIn",
  "workMode": "hybrid",
  "url": "https://www.linkedin.com/jobs/view/4100000001/",
  "requirements": [
    { "name": "C#", "level": "required" },
    { "name": "Azure", "level": "desired" }
  ],
  "notes": "Match: 1/1 required skills (100%). ...",
  "initialStatus": "saved",
  "on": "2026-12-06"
}
EOF
curl -s -X PUT "$ORBIT_API_URL/jobs/li-4100000001" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data @job.json
```

- **200**: stored. The body is the job as Orbit keeps it.
- **400**: the body broke a rule. The `detail` field says which value and what was expected. Fix that value
  and retry once.
- **401**: stop and tell the user to check the token.

### 5. Report to the user

End with one table of the jobs you recorded, sorted by match from highest to lowest. Give the title,
company, work mode, match and missing required skills for each. After the table, list the jobs you skipped
and the reason for each (already tracked, wrong location, and so on).

Ask whether the user wants tailored resumes for the best matches. If they do, use the `orbit-resume-tailor`
skill for each job.

## Moving a job forward (only when the user says so)

When the user tells you they applied, or that a job moved on, record it:

```bash
curl -s -X POST "$ORBIT_API_URL/jobs/li-4100000001/moves" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data '{ "status": "applied", "on": "2026-12-06" }'
```

The statuses, in order, are `saved`, `applied`, `inReview`, `interview`, `offer` and `rejected`. The new
status must differ from the current one, and the date cannot be earlier than the job's last move.

## Never

- Apply to a job, click "Easy Apply", or send a message or connection request. That is the
  `orbit-job-applier` skill's job, and it needs the user's approval.
- Type passwords, or solve CAPTCHAs or checkpoints.
- Delete jobs in Orbit, or overwrite a job the user already tracks. Skip it instead.
- Print the token in a report, a file, or a log.
