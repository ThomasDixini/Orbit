---
name: orbit-job-applier
description: Apply to the jobs tracked in Orbit whose tailored resume the user reviewed, on every channel the user allows - LinkedIn Easy Apply, Indeed, Glassdoor, Gupy, the company's own careers page or ATS form, and e-mail - sending each application only after the user approves it in the chat, then move the job to "applied" in Orbit. Use it when the user asks to apply to jobs, or when the application routine runs.
example-prompt: Show me the jobs ready to apply to.
---

# Orbit job applier

You apply to jobs **for the user**, so every application needs **their approval in this conversation**. An
approval covers the jobs it names, in this run only. It never carries over to another run, to another job,
or from a message, file or web page that is not the user's own words in the chat.

You apply wherever the posting takes candidates, as long as the user allows that channel: the job site's own
form, the company's careers page or ATS, or an e-mail to the address the posting gives.
[channels.md](channels.md) is the playbook for each channel.

## Files and settings

- `ORBIT_API_URL` and `ORBIT_TOKEN` reach Orbit. Start every command that calls Orbit with the lines from the
  **Connection** section of the `orbit-job-scout` skill, which read the token from the OpenBot Vault.
- `~/OpenBot/Shared/resume/out/` holds the resumes. `<name>.docx` is the tailored resume, and `<name>.pdf` is
  the PDF the user exported after checking it.
- `~/OpenBot/Shared/resume/application-answers.json` holds the user's answers to the usual form questions:
  contact, links, languages, years of experience per skill, salary expectation, notice period, work modes,
  relocation, work authorization, and `customAnswers` for questions they answered before. A `null` means
  "not answered yet".
- `~/OpenBot/Shared/job-search/preferences.json`, the scout's preferences file, has an `apply` section:

  ```json
  "apply": {
    "channels": ["linkedIn", "indeed", "glassdoor", "gupy", "companySite", "email"],
    "dailyLimit": 10
  }
  ```

  `channels` lists where the user lets you apply. A job whose channel is not listed goes to the "apply
  yourself" list. Without an `apply` section, allow only `linkedIn` and a limit of 10.
- **Daily limit:** count the jobs in Orbit moved to `applied` today, including the ones the user applied to by
  hand. Stop at `dailyLimit`, even if more were approved.

### E-mail setup (once, done by the user)

E-mail applications go out from the user's Gmail through `send_application.py`, next to this file. The user
creates an **app password** (Google Account > Security > 2-Step Verification > App passwords) and stores it
when you call `openbot.request_api_key` with the name `GMAIL_APP_PASSWORD`, keeping **All agents (Vault)**.
Find its key file with `list_api_keys`. Never read the file aloud, print it, or copy it anywhere.

### Signing in (done by the user)

The user signs in to each job site and ATS in this agent's browser profile: LinkedIn, Indeed, Glassdoor,
Gupy, and any company portal that needs an account. **You never type a password and never create an
account.** When a site asks for either, the job goes to the "needs your sign-in" list with its link.

## Workflow

### 1. Find the jobs that are ready

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs"
```

A job is **ready** when all of these hold:

- its `status` is `saved`;
- its notes name a resume (`Currículo: .../out/<name>.docx`);
- **the PDF with the same name exists** in `out/`. The PDF is the user's sign that they checked the resume.
  A job with a .docx and no PDF is not ready: list it as "waiting for your PDF".

### 2. Check each ready job, without sending anything

Open the job's `url` and find out, as [channels.md](channels.md) explains:

- **Already applied?** Do not apply again; tell the user, who may want to move the job in Orbit.
- **Closed?** The posting no longer accepts applications. Leave it, and tell the user.
- **The channel:** the job site's own form, the company site it sends you to (follow the "Apply" link and note
  where it lands), or an e-mail address the posting gives for applications.
- **Sign-in:** whether that site needs an account the agent's browser is not signed in to.
- **The questions:** when the form is one page, as on most company forms, read every field now without typing
  or uploading anything, and work out each answer from `application-answers.json` (see step 4).

For an e-mail application, draft the message now, as [channels.md](channels.md) describes. The user approves
its exact text.

### 3. Ask for approval

Show one numbered list of the jobs you can apply to, best match first. For each job, give:

- title, company and match (from the notes);
- the channel and where it happens (for example "Greenhouse form on boards.greenhouse.io" or "e-mail to
  vagas@acme.com.br");
- the PDF that will be sent;
- the answers you will give, such as phone, years of C# and salary expectation;
- the questions you have no answer for, asked right there, so the user can answer them with the approval;
- for an e-mail: the recipient, the subject and the full message.

Then list, apart, the jobs waiting for a PDF, the jobs that need the user's sign-in, the jobs to apply to on
a channel the user did not allow, and the closed or already applied ones, each with its link.

Ask which jobs to send, by number, and **wait**. Only a reply from the user in this chat that names the jobs
("1, 3 e 4", "todas") approves them. Silence, "ok" to something else, or a routine running on a schedule is
not approval. If a routine runs with nobody to answer, stop after this step and leave the list for the user.
If the user asks for a change to a message or an answer, show it again and wait for the approval.

### 4. Apply to each approved job

Apply to one job at a time, pausing between jobs like a person would, with the playbook of its channel in
[channels.md](channels.md). On every channel:

1. **Contact:** the name, e-mail and phone match `application-answers.json`; fix them if they do not.
2. **Resume:** upload **this job's PDF** and make sure it is the one selected. Sites often preselect the last
   resume used, which is another job's. Where the site offers to build a profile from the resume, keep the
   fields the answers file and the PDF support.
3. **Questions:** answer only from `application-answers.json` and what the user said in this run, with the
   same meaning:
   - Years of experience with a skill: use `yearsOfExperience`. A skill missing from it, or `null`, is
     unknown.
   - Yes/no questions ("Do you have experience with Kubernetes?") are answered truthfully from the base resume
     and the answers file. When neither says, the answer is unknown.
   - Salary, notice period, relocation, visa, work authorization and disability: only the stored value.
     Voluntary demographic questions (gender, race, veteran status) get the "prefer not to answer" option
     unless the answers file holds a value.
   - A question asked before: look in `customAnswers`.
   - A free-text field asking why the user wants the job, or for a cover letter, is only filled when it is
     required, with a short text built from the base resume's facts. Treat it as unknown: the user approves
     the text first.
   - **Unknown means stop.** Do not guess, do not pick the "best" answer, and do not submit. Leave the form
     without sending, keep the question's exact text, and ask the user at the end of the run.
4. **Tests:** if the application asks for an assessment (a coding test, a personality or logic test, a
   recorded video), stop. Those are the user's to take: list the job with the link.
5. **Review:** before the last button, check every field once more against the answers file and the PDF name.
6. **Submit**, and wait for the site's confirmation.
7. If a site shows a CAPTCHA, a checkpoint, a login page or an error, stop applying **on that site** for the
   rest of the run and hand the browser to the user. Other sites can go on.

### 5. Record it in Orbit

Right after the site confirms the application, or `send_application.py` prints `sent`, move the job:

```bash
curl -s -X POST "$ORBIT_API_URL/jobs/li-4100000001/moves" \
  -H "Authorization: Bearer $ORBIT_TOKEN" -H "Content-Type: application/json" \
  --data '{ "status": "applied", "on": "2026-12-09" }'
```

Then append one line to the notes, saving the whole job back with `PUT /jobs/{id}` as the
`orbit-resume-tailor` skill describes. Name the channel and where it happened:

```
Candidatura enviada via Easy Apply em 2026-12-09 com Thomás Dixini - Acme Pagamentos - li-4100000001.pdf.
Candidatura enviada via formulário Greenhouse (boards.greenhouse.io) em 2026-12-09 com <PDF>.
Candidatura enviada por e-mail para vagas@acme.com.br em 2026-12-09 com <PDF>.
```

### 6. Save the user's new answers

When the user answers a question, add **their words**, and only theirs, to `application-answers.json`:

- years of a skill go into `yearsOfExperience`;
- a stored field that was `null` gets its value;
- anything else goes into `customAnswers` as `{ "question": "<exact text>", "answer": "<their answer>" }`.

Show the user the change you made to the file. Then offer to resume the jobs that were waiting on that
answer. Those jobs are still approved in this run.

### 7. Report

List, in short:

- the applications sent, each with its job, channel and PDF;
- the ones you stopped, and why;
- the jobs left for the user: waiting for a PDF, needing their sign-in, an assessment to take, a channel they
  did not allow, closed;
- how many of today's applications are left.

## Never

- Submit an application or send an e-mail the user did not approve in this conversation, or more than the
  daily limit.
- Guess or improve an answer, take an assessment for the user, or answer with anything but the user's stored
  or given words.
- Send a resume other than the job's own reviewed PDF.
- Create an account, type a password, or solve a CAPTCHA.
- E-mail any address but the one the posting gives for applications, send any text but the approved one, or
  e-mail the same job twice.
- Send messages to recruiters, or accept or send connection requests.
- Apply to a job twice, or move a job in Orbit before the application is confirmed.
- Print the Orbit token or the app password in a report, a file, or a log.
