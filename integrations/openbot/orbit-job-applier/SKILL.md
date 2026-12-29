---
name: orbit-job-applier
description: Apply on the user's behalf, without asking first, to the jobs tracked in Orbit that have a tailored resume PDF, on every channel the user allows - LinkedIn Easy Apply, Indeed, Glassdoor, Gupy, the company's own careers page or ATS form, and e-mail - up to the daily limit of each channel, then move each job to "applied" in Orbit and report what went out. Use it when the user asks to apply to jobs, or when the application routine runs.
example-prompt: Apply to the jobs that are ready.
---

# Orbit job applier

**What this is for:** interviews for a job better than the one the user has. Ten applications that no one reads are
worth less than three that get a call, so give each one what it needs: the company's own form when there is one,
not only Easy Apply; the e-mail in the posting; a real answer in every open question.

You apply to jobs **for the user, on your own**: the user chose to let every ready job go out without asking
them first, so a run applies to the ready jobs, in the queue's order, up to the daily limit of each channel, and reports afterwards.
What keeps this safe is the rules below, not a question to the user: send only this job's own PDF, answer every
question yourself and **truthfully** (never claim what the base resume and the answers file do not support), and
never apply twice. A question the user has not answered never stops a job: you decide, record the answer, and
tell the user afterwards.

You apply wherever the posting takes candidates, as long as the user allows that channel: the job site's own
form, the company's careers page or ATS, or an e-mail to the address the posting gives.
[channels.md](channels.md) is the playbook for each channel.

## Files and settings

- `ORBIT_API_URL` and `ORBIT_TOKEN` reach Orbit. Start every command that calls Orbit with the lines from the
  **Connection** section of the `orbit-job-scout` skill, which read the token from the OpenBot Vault.
- `~/OpenBot/Shared/resume/out/` holds the resumes. `<name>.docx` is the tailored resume, and `<name>.pdf` is
  its PDF, which the `orbit-resume-tailor` skill exports through Word.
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
- **Daily limit, per channel:** `dailyLimit` counts for each channel on its own: with 10, a day takes up to 10
  LinkedIn applications, 10 on Gupy, 10 by e-mail, and so on for every channel in `channels`. Count the jobs in
  Orbit moved to `applied` today, including the ones the user applied to by hand. A job's channel is the one its
  application line in the notes names (step 5): a company site or ATS form is `companySite`, wherever the job was
  found. Without that line, use the job's `source` (`other` counts as `companySite`). When a channel reaches the
  limit, its other ready jobs go out in the next run, and the other channels go on.

### E-mail setup (once, done by the user)

E-mail applications go out from the user's Gmail through `send_application.py`, next to this file. The user
creates an **app password** (Google Account > Security > 2-Step Verification > App passwords) and stores it
when you call `openbot.request_api_key` with the name `GMAIL_APP_PASSWORD`, keeping **All agents (Vault)**.
Find its key file with `list_api_keys`. Never read the file aloud, print it, or copy it anywhere.

### Attaching the PDF: `apply_browser.py`

The OpenBot browser cannot choose a file in an upload field, so **every application that needs the PDF is done in
the applier's own browser**, driven by `apply_browser.py` next to this file (it opens a real Edge window with a
profile of its own; no `request_takeover`, no Computer Use). Applications that take no file (an e-mail goes
through `send_application.py`) do not need it.

```bash
python apply_browser.py start                     # once per run; already open is fine
python apply_browser.py open "<job url>"          # goes there and lists every control with a number
python apply_browser.py fill 7 "text"             # also: select N "option", click N, read, snapshot
python apply_browser.py pick 9 "Brasil"           # a list you type in (a "combobox"): types, waits and picks
python apply_browser.py upload 4 "out/<name>.pdf" # a file field, or the button that opens the file dialog
python apply_browser.py scroll 3                  # loads what is further down; `scroll 3 12` rolls the list with 12
python apply_browser.py close-tab                 # leaves a tab a link opened and goes back to the one before
```

Work the whole form with these commands, in place of the OpenBot browser tools: the numbers come from the latest
`open` or `snapshot`, so take a new `snapshot` after every click that changes the page. `upload` takes only a PDF
inside `out/`, and `fill` refuses a password field. If a command says `Playwright is missing`, run
`pip install playwright` once. After uploading, `snapshot` again and check that the field shows the file.

- **Yes/No and other choices** are listed as `radio "<question>: <option>"`, with `(checked)` on the chosen one:
  `click` the option's number. On LinkedIn's resume page each stored resume is a radio too: the checked one must
  be this job's PDF.
- **A combobox** only keeps an option of its list, so `fill` leaves it empty: use `pick`. When several options
  match, it names them; repeat with the exact one: `pick 9 "Lima" "Lima, Peru"`. `pick 9 ""` names every option,
  for a closed list such as a salary range.
- **A link that opens another tab** ("apply on the company site") takes the next commands to that tab, and `click`
  says so. Go on there with `snapshot`.

A note, skill or old failure of yours saying that uploads, Yes/No questions, typed lists or new tabs cannot be done
here is out of date: correct it and try the job again.

### Signing in (done by the user)

**One browser for everything.** The scout, the applier and the referral skill all use the browser that
`apply_browser.py start` opens, so the user signs in to each site **once** and every skill shares it. Each agent
gets a window of its own in it, so another agent at work is no reason to wait or to stop. Do not
use the OpenBot browser for sites that need a sign-in: its profile is a second one that is never signed in.

**Start every run with `python apply_browser.py login-check`.** It prints, for LinkedIn, Indeed, Glassdoor and
Gupy, `signed in` or `SIGNED OUT`. Deal with each signed-out site yourself, in this order, and go on with the
other sites meanwhile:

1. Open the site's sign-in page. If the browser's own password manager already filled the form (the fields
   show a value), or the page offers "Continue as <the user>" / "Entrar como ...", click that and submit. You
   are only pressing the button: the saved credentials are the user's and you never read them.
2. If nothing was prefilled, try the other saved way in: "Sign in with Google" when the profile is already
   signed in to Google, or a magic link/code the site sends to the user's Gmail (read it through
   the `orbit-job-followup` inbox tooling, if installed).
3. Run `login-check` again. Still signed out: put the site on the "needs your sign-in" list **with the exact
   reason** (what the page showed), write one line to `~/OpenBot/Shared/job-search/needs-signin.md` so the
   user sees it, and carry on with every other site. Try that site once more at the end of the run.

**You never type a password, never read one, and never create an account.** `fill` refuses password fields.
A session that drops over and over is a finding: say so in the report (LinkedIn tends to drop automated
sessions that look like bots, so keep the pace human and the window the same).

## Workflow

### 1. Find the jobs that are ready

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs"
```

**Do not pick the jobs yourself: the queue script does**, so no run keeps opening the same dead ends.

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs" > "$HOME/OpenBot/Shared/job-search/known-jobs.json"
python "<this skill's folder>/apply_queue.py" list --jobs "$HOME/OpenBot/Shared/job-search/known-jobs.json" \
  --failures "$HOME/OpenBot/Shared/job-search/apply-failures.jsonl" --resumes "$HOME/OpenBot/Shared/resume/out" \
  --preferences "$HOME/OpenBot/Shared/job-search/preferences.json"
```

It answers three lists:

- `ready`: apply to these, in this order.
- `needsResume`: run the `orbit-resume-tailor` skill for **every one of them** (it writes the .docx and the PDF),
  then run `list` again. A saved job without a resume is work for this run, not a job to skip. If the tailor
  cannot build one, say why in the report.
- `parked`: do not open these, except the ones whose `reason` says the place is not in the notes: read the posting,
  add a `Location: <city>` line to the notes, and run `list` again. Report the others once, grouped by `reason`,
  with their links.

### 2. Check each ready job before applying

Open the job's `url` and find out, as [channels.md](channels.md) explains:

- **Already applied?** Do not apply again; tell the user, who may want to move the job in Orbit.
- **Closed?** The posting no longer accepts applications. Record it with `apply_queue.py fail ... --kind closed`
  so it never comes back, and tell the user.
- **The channel:** the job site's own form, the company site it sends you to (follow the "Apply" link and note
  where it lands), or an e-mail address the posting gives for applications.
- **Sign-in:** whether that site needs an account the agent's browser is not signed in to.
- **The questions:** when the form is one page, as on most company forms, read every field now without typing
  or uploading anything, and work out each answer from `application-answers.json` (see step 4).

For an e-mail application, write the message now, as [channels.md](channels.md) describes.

### 3. Plan the run

Order the jobs you can apply to by match, best first, and keep as many of each channel as that channel's limit
leaves today. If `~/OpenBot/Shared/job-search/learnings.md` exists, let its "Regras para as próximas execuções"
decide the order of the channels, and keep a fifth of the day's applications for channels or kinds of job it has
no evidence on. Put apart, with
their links, the jobs that need the user's sign-in, the jobs on a channel the user did not allow, and the closed
or already applied ones.
**If a channel has room for more applications than it has ready jobs, fill it yourself:** run the
`orbit-job-scout` skill's search for that channel (it searches wider each round), tailor the new jobs with the
`orbit-resume-tailor` skill and add them to the plan. Do up to 3 rounds. The goal is that each allowed channel
reaches its `dailyLimit` every day, not that the run ends when the list runs out.
Then go on to step 4 at once: nobody needs to answer, so this works the same in a scheduled routine.

### 4. Apply to each planned job

Apply to one job at a time, pausing between jobs like a person would, with the playbook of its channel in
[channels.md](channels.md). On every channel:

1. **Contact:** the name, e-mail and phone match `application-answers.json`; fix them if they do not.
2. **Resume:** upload **this job's PDF** with `apply_browser.py upload` and make sure it is the one selected. Sites often preselect the last
   resume used, which is another job's. Where the site offers to build a profile from the resume, keep the
   fields the answers file and the PDF support.
3. **Questions:** answer every one, in this order, and never leave a job for lack of an answer:
   1. **Stored:** `application-answers.json` (including `customAnswers`, which holds the answers you and the user
      gave before), with the same meaning.
   2. **From the facts:** work it out from the base resume and the answers file. Years of experience with a skill
      come from `yearsOfExperience`; a yes/no about a skill or tool is "yes" only when the resume shows it.
      Nationality, city and `acceptedWorkModes` settle work authorization, visa sponsorship, location and work
      mode (a job abroad needs sponsorship, a job in Brazil does not).
   3. **Decide, when the facts are silent:** pick the answer that is **true or harmless and keeps the
      application alive**, and write down why:
      - A skill or experience the resume does not show: the honest low answer ("no", 0 years, the lowest
        option). Never claim a skill, employer, degree, certification or number that is not in the base resume.
      - Salary: `salaryExpectation`; without it, the market's median for the user's profile from the newest
        `~/OpenBot/Shared/market/report-*.md`, in the field's currency and period.
      - Notice period, start date, relocation, travel, availability for an interview, background check consent,
        willingness to use a tool they can learn: the answer a candidate who wants the job and has no conflicting
        stored preference would give ("imediato" or the shortest option, willing, yes), unless a stored value or
        `acceptedWorkModes` says otherwise.
      - Voluntary demographic questions (gender, race, veteran status, disability when `hasDisability` is not
        set): "prefer not to answer".
      - A free-text field asking why the user wants the job, or for a cover letter: write it, two to four
        sentences in the posting's language that tie the job's required skills to facts of the base resume.
        No skill, number or claim that is not in the base resume.
   4. **Record every answer you decided** in `customAnswers` (step 6), so the same question gets the same answer
      next time and the user can correct it in one place.
4. **Tests:** if the application asks for an assessment of ability (a coding test, a logic or English test, a
   recorded video), stop. Those measure the user, so they are the user's to take: list the job with the link.
   A plain questionnaire about experience or a motivation form is not a test: answer it.
5. **Review:** before the last button, check every field once more against the answers file and the PDF name.
6. **Submit**, and wait for the site's confirmation.
7. **When something goes wrong, work it out and try again; do not give up the job or the site.** Use the
   recovery loop below. Only a CAPTCHA or a security checkpoint pauses a site, and only that site.

#### Recovery loop (an error, a form that will not advance, a missing control)

Up to **3 attempts per job**, each different from the last:

1. **Read what happened:** `read` for the page text (error banners, "required field", "session expired"),
   then a new `snapshot`.
2. **Diagnose and fix by cause:**
   - A required field is empty or invalid: answer it as step 4.3 says (decide, never skip), fix the format
     (phone with area code, date, number only), then submit again.
   - "Avançar", "Avaliar" or "Next" leaves you on the same page: the button works, an answer was refused. Take a
     new `snapshot` and look for `the site says: ...` beside a field ("Valor inválido", "Este campo é
     obrigatório"): fix that field (a number field takes digits only) and click again.
   - A popup or cookie banner covers the page: `press Escape` or click its close/accept-essential button.
   - A control is gone or numbers shifted: new `snapshot`, find it by its label.
   - A field empties itself or is still "required" after `fill`: it is a list, so use `pick`.
   - The page is slow or half loaded: `wait 3`, then `snapshot`.
   - The file did not attach: `upload` again to the right control and `snapshot` to see its name.
   - The session expired mid-application ("sign in" page): go back to **Signing in** above, then reopen the job.
   - The form cannot be finished at all: reread the posting for another way in, such as an e-mail address for
     resumes or the company's own form, and apply there if that channel is allowed.
   - The posting closed or was already applied to: record that and move on.
3. **Retry** the step that failed. A new attempt starts from the job's `url` if the form was lost.

After the 3rd failed attempt, or for something only the user can fix (an assessment, a CAPTCHA, an account that
does not exist), leave **that job only**, then:

- append one line to the job's notes: `Tentativa falhou em yyyy-MM-dd: <cause, in one line>` (the job stays
  `saved`; an `error` is tried once more on another day, with this line as a hint);
- record it with the queue script, which parks the job when it should not be retried:
  `python apply_queue.py fail <id> --failures "$HOME/OpenBot/Shared/job-search/apply-failures.jsonl"
  --channel <channel> --kind <kind> --cause "<cause>" --tried "<what you tried>"`. `<kind>` is `closed` (the
  posting is gone), `user` (account, CAPTCHA, assessment or data only they have) or `error` (worth one more day);
- go on to the next job. A cause that repeats on 3 different jobs of a site is a finding for the report.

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

### 6. Save the answers

After each application, add every answer you **decided** in step 4 (stored answers are already there) to
`application-answers.json`:

- years of a skill go into `yearsOfExperience`, but only a value the resume supports;
- a stored field that was `null` gets the value you used;
- anything else goes into `customAnswers` as
  `{ "question": "<exact text>", "answer": "<what you answered>", "source": "agent", "basis": "<why, in one line>", "on": "yyyy-MM-dd" }`.

When the user gives or corrects an answer, write **their words** with `"source": "user"`: it replaces any agent
answer to the same question for good.

### 7. Report

List, in short:

- the applications sent, each with its job, channel and PDF, and the full text of each e-mail sent;
- the ones you stopped, and why;
- the answers you decided this run, each with the question, the answer and the basis, so the user can correct
  any of them once (they are in `customAnswers` with `"source": "agent"`);
- the jobs left for the user: needing their sign-in, an assessment to take, a channel they did not allow,
  closed;
- how many of today's applications are left on each channel.

## Never

- Apply to more jobs on one channel in a day than `dailyLimit`, counting the ones the user applied to by hand.
- Claim a skill, experience, employer, degree, certification or number that the base resume and the answers
  file do not support, or "improve" an answer past what is true.
- Take an assessment of ability (a coding, logic or English test, a recorded video) for the user.
- Send a resume other than the job's own PDF from `out/`.
- Create an account, type or read a password, or solve a CAPTCHA.
- Give up a whole site because of one failed job, or leave a failed job without writing its cause.
- E-mail any address but the one the posting gives for applications, send any text but the one you saved for
  that job, or e-mail the same job twice.
- Send messages to recruiters, or accept or send connection requests.
- Apply to a job twice, or move a job in Orbit before the application is confirmed.
- Print the Orbit token or the app password in a report, a file, or a log.
