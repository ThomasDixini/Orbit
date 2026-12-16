---
name: orbit-resume-tailor
description: Write a resume tailored to one job tracked in Orbit, as a Word (.docx) file built from the user's own template and its PDF, choosing and rephrasing only facts from their base resume. Use it when the user asks for a resume, CV or "currículo" for a job, or for every saved job that has no resume yet.
example-prompt: Write my resume for the job li-4100000001.
---

# Orbit resume tailor

For one job, you write a short **tailoring file**: what the resume says first, which bullets it keeps and in
what order, and which skills lead the tech stack. Then `tailor_resume.py`, next to this file, builds a .docx
from the user's own Word template and exports its PDF through the Word installed on the PC. That PDF is what the
`orbit-job-applier` skill sends, with no step by the user in between, so check your tailoring file well: no one
reviews it before it goes out.

**The goal is an interview, not a mirror of the base resume.** The user learns any technology fast and handles
the interview themselves, so the resume is written to pass the ATS (aim for every keyword of the posting) and
to make a recruiter call. The posting leads; the base resume supplies the real experience to hang it on.

- **Fixed facts, never changed** (a background check can verify them): companies, job titles, dates, education,
  certifications and every number/metric. The script refuses a tailoring that touches the jobs, the numbers or
  the headings.
- **Flexible, and meant to be bent toward the posting**: the summary, the wording of bullets, and the tech
  stack. Put in the skills, tools, methodologies and keywords the posting asks for, even when the base resume
  lacks them, using the posting's exact spelling ("Kubernetes", "CI/CD", "mensageria", "APIs RESTful").

## Files

They live in the user's shared OpenBot folder (`~/OpenBot/Shared/resume/`), never in the repository:

| File | What it is |
|---|---|
| `template.docx` | The user's resume in Word. The header (name, contacts), fonts, bullets and margins come from it. |
| `base-resume.json` | Every fact of the resume, in Portuguese: summary, jobs with all their bullets, tech stack, projects, education. Only the user edits it. |
| `base-resume.<language>.json` | The same facts in another language, such as `base-resume.en.json`, reviewed by the user. |
| `template.<language>.docx` | Optional: the template for that language, when its header has words to translate. |
| `tailored/<job id>.json` | The tailoring file you write for a job. |
| `out/` | The finished .docx files and their PDFs. |

Every resume is written in **the posting's language**, from the base resume in that language:
`base-resume.json` for Portuguese, `base-resume.en.json` for English, and so on. A language with no reviewed
base resume gets no resume yet (see step 1).

## Workflow

### 1. Read the job

Get the job from Orbit. Start the command with the two lines that load `ORBIT_API_URL` and `ORBIT_TOKEN`
from the Vault, as the **Connection** section of the `orbit-job-scout` skill shows; every Orbit call in this
skill needs them:

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/jobs"
```

Find the job by `id`. Its `requirements` (required and desired skills) and `notes` (match, summary) are
what the resume must answer. If the job has a `url`, open the posting to catch its wording, such as
"APIs RESTful" versus "APIs REST", or "mensageria" versus "filas".

**The language.** Find the posting with the same `id` in `GET /job-postings?since=<90 days ago>` and read its
`language` (`pt`, `en`, ...). With no posting, use the language the job page is written in.

- `pt`: use `base-resume.json` and `template.docx`.
- Any other language: use `base-resume.<language>.json`, and `template.<language>.docx` if it exists, else
  `template.docx`.
- If that base resume does not exist, stop for this job and tell the user. Offer to draft it: a faithful
  translation of `base-resume.json` into `base-resume.<language>.draft.json`, with the same ids, numbers,
  dates and skill names, and the section titles and `techStackLabel` translated. The user reviews the draft
  and renames it to `base-resume.<language>.json`; only then can resumes in that language be built.

### 2. Write the tailoring file

Write `~/OpenBot/Shared/resume/tailored/<job id>.json`:

```json
{
  "jobId": "li-4100000001",
  "company": "Acme Pagamentos",
  "summary": "Desenvolvedor Backend .NET com experiência profissional em **C#**, **ASP.NET Core** ...",
  "experience": [
    {
      "id": "vms",
      "bullets": [
        { "from": "vms-query-refactor" },
        { "from": "vms-rest-apis", "text": "Desenvolvimento de **APIs RESTful** para ..." }
      ]
    }
  ],
  "techStack": ["C#", "ASP.NET Core", "Entity Framework Core", "SQL Server"],
  "projects": [
    { "id": "lvsports", "bullets": [{ "from": "lvsports-payments" }] }
  ]
}
```

- **`summary`**: two or three lines in the posting's language that open with the job's title and its top
  required skills, in the posting's words. Combine real experience with the posting's stack. Any number in it
  must exist in the base resume. Leave it out to keep the base summary.
- **`experience`**: every job of the base resume, each with its most relevant bullets first. `from` is the
  bullet's id in `base-resume.json`. Drop a bullet only when it is irrelevant to this job, and keep at least
  three bullets for the current job.
- **`text`** (optional): a rephrasing of the bullet that weaves in the posting's keywords. Keep the original
  achievement and every number of the original bullet, but you may name the posting's tools and practices
  where they plausibly fit the same work (e.g. "deploy" becoming "deploy via **CI/CD** em **Kubernetes**",
  "APIs REST" becoming "**APIs RESTful**" with "mensageria"). Do not add new numbers. Prefer touching the
  bullets of the most recent and most relevant jobs; keep each bullet believable for its job and seniority.
- **New bullets**: when the base bullets say little about what the posting asks, add `{ "text": "..." }` with
  no `from`. It states work the posting's skills would imply (e.g. "Implantação de serviços em **Kubernetes**
  com pipelines **CI/CD**"), placed in the job or project where it is most believable, under the same
  seniority and scope. It carries **no numbers**: the script refuses any. The length cap still holds, so a new
  bullet usually replaces a less relevant one.
- **`techStack`**: the job's required skills first, then desired ones, all in the posting's spelling, then the
  base skills still relevant. It may include skills missing from the base resume. Drop what the job ignores.
  Cover **every** required and desired skill of the posting somewhere (stack, summary or a bullet): that is
  what takes the ATS match to 100%.
- **`projects`**: the projects that help this job, with their most relevant bullets. Leave out a project that
  does not help.
- `**bold**` marks words to stand out: the job's key skills and the results. `[label](url)` makes a link.

A required skill the user has not used professionally **does** go into the resume (stack, plus summary or a
bullet when it fits). It also goes into the Orbit notes as a **study list** (step 4), so the user can read up
before the interview.

### 3. Build the .docx and the PDF

Use the base resume and template of the posting's language (step 1). For a Portuguese posting:

```bash
python tailor_resume.py \
  --base ~/OpenBot/Shared/resume/base-resume.json \
  --template ~/OpenBot/Shared/resume/template.docx \
  --tailoring ~/OpenBot/Shared/resume/tailored/li-4100000001.json \
  --out-dir ~/OpenBot/Shared/resume/out
```

The script reads and writes only inside the resume folder, which is `~/OpenBot/Shared/resume` unless the
`ORBIT_RESUME_DIR` environment variable names another one. It refuses a path outside that folder.

It takes about ten seconds more than the .docx alone, because Word opens in the background to draw the PDF. It
prints one JSON line:

- `{"output": ".../out/<name>.docx", "pdf": ".../out/<name>.pdf"}` means both are built. The job is now ready
  for the `orbit-job-applier` skill.
- `{"error": "..."}` (exit code 2) means nothing usable was built. When the message says Word could not export,
  run it once more (Word may have been busy); if it fails again, tell the user, because no PDF means no
  application. Otherwise the tailoring broke a rule. The message names the value. Fix the tailoring file and run
  it again. The rules:
  - Every job of the base resume is present, and every bullet with a `from` comes from its own job or project.
  - A bullet with only `text` is new and may contain no numbers.
  - A bullet keeps the numbers of its original (no "40%" becoming "60%"), and the summary only uses numbers
    found in the base resume.
  - The tech stack is not empty. Its skills are free.
  - The resume is at most 5% longer than the base resume, so it stays on one page. Shorten or drop bullets.

### 4. Record it in Orbit

Append to the job's notes, without removing what is there, and save the job back. `PUT /jobs/{id}` replaces
the details, so send every field as `GET /jobs` returned it. Send `requirements` as `{ name, level }` only.
Use the job's current `status` as `initialStatus` and the `on` of its first status change; Orbit ignores
both for a job that already exists, but requires them.

```
Currículo: ~/OpenBot/Shared/resume/out/Thomás Dixini - Acme Pagamentos - li-4100000001.docx
Ajustes: resumo focado em performance de banco; bullets de SQL primeiro; stack sem SignalR.
Estudar antes da entrevista (no currículo, mas sem experiência real): Kubernetes, Terraform.
```

Keep the notes at 4000 characters or less: shorten older resume lines before cutting anything else.

### 5. Report to the user

Give the path of the PDF and the changes, in short: what leads the summary, which bullets moved up or were
dropped, and which skills on the resume the user has not used yet (the study list). The user does not need to
do anything. If they edit the .docx in Word, they save the PDF again with the same name, or ask you to run step
3 with that .docx; the applier always sends the PDF that is in `out/`.

## Never

- Add a job, project, company, title, date, degree, certification or number that is not in `base-resume.json`.
  Skills and keywords are the exception: they follow the posting.
- Edit `base-resume.json`, a `base-resume.<language>.json` or a template. Tell the user what is missing
  instead; only they can add facts. A draft translation goes only to a new `.draft.json` file.
- Write a resume from a base resume the user has not reviewed, or translate one yourself and build from it.
- Send the resume anywhere, or apply to the job. Applying is the `orbit-job-applier` skill's job.
