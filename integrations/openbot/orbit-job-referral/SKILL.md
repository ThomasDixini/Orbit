---
name: orbit-job-referral
description: Ask for a referral on LinkedIn for the jobs the user applied to through Orbit. Find one person at each hiring company who can refer the user (a connection, an ex-colleague, a former classmate, an engineer in the job's area or the company's tech recruiter), send them a connection request, and once connected a short, personal message asking for a referral, on the user's behalf without asking first. Use it after applications go out, when the user asks for referrals, or when the referral routine runs.
example-prompt: Ask for referrals for the jobs I applied to this week.
---

# Orbit job referral

A cold application turns into an interview about 3% of the time; a referred one, far more often. So for each job
the user applied to, you find **one** person at the company who can put the user's name in front of the team,
and ask them, as the user, on LinkedIn.

The user chose to let these go out **without asking them first**. What keeps the asks good is the rules below,
which `referral_log.py` enforces: one person per company, never the same person twice, a daily limit, and every
message written for its person.

## Files and settings

They live in the job-search folder, `~/OpenBot/Shared/job-search/` (or the folder `ORBIT_JOB_SEARCH_DIR` names):

| File | What it is |
|---|---|
| `referrals.jsonl` | Every invite and message sent. Written only by `referral_log.py`. |
| `referrals/<job id>-<person>.txt` | The exact text of each note and message, such as `referrals/li-4100000001-ana-lima.txt`. |
| `preferences.json` | The scout's preferences. Its optional `referral` section sets the daily limits. |

```json
"referral": { "dailyInvites": 10, "dailyMessages": 10, "appliedWithinDays": 14 }
```

`appliedWithinDays` says how recent an application must be to get a referral ask (14 by default).

The facts about the user come from `~/OpenBot/Shared/resume/base-resume.json`, and their name from
`~/OpenBot/Shared/resume/application-answers.json`. Orbit calls start with the lines of the **Connection**
section of the `orbit-job-scout` skill. The user signs in to LinkedIn in this agent's browser.

Run the script from the job-search folder:

```bash
cd ~/OpenBot/Shared/job-search
SKILL_DIR="<this skill's folder>"
```

## Workflow

### 1. See where things stand

```bash
python "$SKILL_DIR/referral_log.py" today
python "$SKILL_DIR/referral_log.py" pending
```

`today` gives what is left of each limit. `pending` lists the people invited who have not been sent the ask yet.

### 2. Finish the pending asks first

For each pending person, open their profile. When LinkedIn now shows them as a 1st-degree connection ("1º",
"1st", or a **Enviar mensagem** / **Message** button), write and send the ask (steps 5 and 6). When the invite
is still pending, leave it. An invite older than 21 days that was never accepted is dropped: do not invite
anyone else at that company until the script allows it.

### 3. Choose the jobs

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs"
```

Take the jobs whose last `statusChanges` entry is `applied`, with an `on` date within `appliedWithinDays`, best
match first (the match is in the notes). Skip a job whose company is hidden ("Empresa Confidencial") or is a
staffing agency whose client is not named, and a job whose notes already have an `Indicação:` line.

### 4. Find one person per company

Open the company's LinkedIn page, then **Pessoas** / **People**, and search it with the job's area (".NET",
"backend", "engenharia", "tech lead", "recrutamento tech"). Prefer, in this order:

1. someone who is already the user's 1st-degree connection;
2. someone who worked at a company of the base resume, or studied at the user's school (the base resume's
   education);
3. an engineer, tech lead or engineering manager in the job's area, a 2nd-degree connection if possible;
4. a tech recruiter or talent acquisition person of that company.

Their profile must show them working at that company **now**. Before acting, ask the script:

```bash
python "$SKILL_DIR/referral_log.py" check --kind invite --job li-4100000001 --company "Acme Pagamentos" \
  --person "https://www.linkedin.com/in/ana-lima/"
```

Use the profile link as LinkedIn shows it, without tracking parameters. `"allowed": false` means skip this
person (the `reason` says why); when it says someone at the company was already asked, skip the company.

### 5. Write the note or the message

Write in the language of the person's profile (Portuguese by default), as the user, in plain words. Never
claim to know the person, and only mention what their profile really shows.

**The connection note** (at most 200 characters), when LinkedIn lets you add one:

> Oi Ana! Sou dev backend .NET e me candidatei à vaga de Desenvolvedor .NET Pleno da Acme. Posso te fazer uma
> pergunta rápida sobre o time?

When LinkedIn only offers to send without a note (the monthly allowance of notes is used up), send it without
one. The ask goes in the message after they accept.

**The message** (3 to 5 short lines, at most 1,000 characters), once they are a connection:

1. Greet them by first name, and thank them for connecting when they just accepted.
2. The job: its title, and its link.
3. One sentence on why the user fits, built only from base resume facts that answer the job's required skills.
4. The ask, easy to say no to: "Se fizer sentido, você poderia me indicar ou me dizer quem é a melhor pessoa
   para falar sobre a vaga?"
5. Thanks, and the user's first name.

Each text goes in its own file, `referrals/<job id>-<person>.txt`. Run `check` again with `--text-file`: it
refuses a text too close to one already sent, so write each one for its person.

### 6. Send, one at a time

Pause between people like a person would.

- **Invite:** on the profile, **Conectar** / **Connect** (under **Mais** / **More** when it is not shown), then
  **Adicionar nota** / **Add a note**, paste the note, **Enviar** / **Send**.
- **Message:** **Enviar mensagem** / **Message**, paste the text, send.

Right after LinkedIn shows it as sent, record it:

```bash
python "$SKILL_DIR/referral_log.py" record --kind invite --job li-4100000001 --company "Acme Pagamentos" \
  --person "https://www.linkedin.com/in/ana-lima/" --text-file referrals/li-4100000001-ana-lima.txt
python "$SKILL_DIR/referral_log.py" record --kind message --job li-4100000001 --company "Acme Pagamentos" \
  --person "https://www.linkedin.com/in/ana-lima/" --text-file referrals/li-4100000001-ana-lima.txt
```

Leave out `--text-file` for an invite sent without a note. If LinkedIn shows a warning, a limit of invitations,
a sign-in or a CAPTCHA, stop every LinkedIn action for this run and tell the user.

### 7. Answer the people who replied

Open **Mensagens** / **Messaging** and read the conversations with the people in `referrals.jsonl`. Answer them
the same day:

- They will refer the user, or did: thank them, and add `Indicação: <name> (<profile link>) em <yyyy-MM-dd>.` to
  the job's notes in Orbit, saving the whole job back with `PUT /jobs/{id}` as the `orbit-resume-tailor` skill
  describes.
- They ask for the resume: attach this job's PDF from `~/OpenBot/Shared/resume/out/` if the message box takes a
  file; otherwise tell the user.
- They ask about the user's experience: answer only from the base resume.
- They are a recruiter, or they ask about salary, availability, an interview or anything the facts do not
  answer: do not reply. Leave it to the user, with a draft in the report.
- They say no: thank them briefly. Never insist.

### 8. Report

In short: the invites and messages sent (person, company, job), the pending invites, the replies and what you
answered, the conversations left to the user with their drafts, and what is left of today's limits.

## Never

- Contact a second person at a company within 60 days, the same person twice, or more than the daily limits.
  `referral_log.py` refuses these; never send what it refused.
- Ask someone who does not work at the hiring company now, or anyone for a job the user did not apply to.
- Invent facts about the user, pretend to know the person, or flatter them with anything their profile does not
  show.
- Follow up a person who did not answer, or ask them again for another job.
- Reply to a recruiter, or talk about salary, availability or interviews. Those are the user's.
- Send an InMail, e-mail the person, or attach anything but the job's own PDF when they ask for it.
- Type a password, or solve a CAPTCHA.
- Print the Orbit token in a report, a file or a log.
