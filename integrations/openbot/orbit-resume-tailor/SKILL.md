---
name: orbit-resume-tailor
description: Write a resume tailored to one job tracked in Orbit, as a Word (.docx) file built from the user's own template, choosing and rephrasing only facts from their base resume. Use it when the user asks for a resume, CV or "currículo" for a job, or for every saved job that has no resume yet.
example-prompt: Write my resume for the job li-4100000001.
---

# Orbit resume tailor

For one job, you write a short **tailoring file**: what the resume says first, which bullets it keeps and in
what order, and which skills lead the tech stack. Then `tailor_resume.py`, next to this file, builds a .docx
from the user's own Word template. The user opens the .docx, checks it, and exports the PDF.

You **never invent**. Every job, title, date, company, number and skill comes from the base resume. The
script enforces the hardest rules and refuses a tailoring that breaks them; the rest is on you.

## Files

They live in the user's shared OpenBot folder (`~/OpenBot/Shared/resume/`), never in the repository:

| File | What it is |
|---|---|
| `template.docx` | The user's resume in Word. The header (name, contacts), fonts, bullets and margins come from it. |
| `base-resume.json` | Every fact of the resume, in Portuguese: summary, jobs with all their bullets, tech stack, projects, education. Only the user edits it. |
| `base-resume.<language>.json` | The same facts in another language, such as `base-resume.en.json`, reviewed by the user. |
| `template.<language>.docx` | Optional: the template for that language, when its header has words to translate. |
| `tailored/<job id>.json` | The tailoring file you write for a job. |
| `out/` | The finished .docx files. |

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

- **`summary`**: two or three lines in Portuguese that lead with what the job asks for and the user truly
  has. You may combine facts from anywhere in the base resume, for example SQL Server from the job and
  PostgreSQL from a project. Leave it out to keep the base summary.
- **`experience`**: every job of the base resume, each with its most relevant bullets first. `from` is the
  bullet's id in `base-resume.json`. Drop a bullet only when it is irrelevant to this job, and keep at least
  three bullets for the current job.
- **`text`** (optional): a rephrasing of the bullet that uses the posting's words for **the same thing**, such
  as "APIs REST" becoming "APIs RESTful". It keeps every number of the original bullet, adds no technology the
  original does not name, and keeps the same claim. Omit `text` to keep the original wording, which is the
  safer choice.
- **`techStack`**: skills from the base tech stack only, the job's required skills first. Drop the ones the
  job does not care about.
- **`projects`**: the projects that help this job, with their most relevant bullets. Leave out a project that
  does not help.
- `**bold**` marks words to stand out: the job's key skills and the results. `[label](url)` makes a link.

A required skill the user does not have **never** goes into the resume. It goes into the Orbit notes as a
gap (step 4).

### 3. Build the .docx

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

It prints one JSON line:

- `{"output": ".../out/Thomás Dixini - Acme Pagamentos - li-4100000001.docx"}` means the .docx is built.
- `{"error": "..."}` (exit code 2) means the tailoring broke a rule. The message names the value. Fix the
  tailoring file and run it again. The rules:
  - Every job of the base resume is present, and every bullet comes from its own job or project.
  - A bullet keeps the numbers of its original (no "40%" becoming "60%"), and the summary only uses numbers
    found in the base resume.
  - The tech stack is a subset of the base tech stack.
  - The resume is at most 5% longer than the base resume, so it stays on one page. Shorten or drop bullets.

### 4. Record it in Orbit

Append to the job's notes, without removing what is there, and save the job back. `PUT /jobs/{id}` replaces
the details, so send every field as `GET /jobs` returned it. Send `requirements` as `{ name, level }` only.
Use the job's current `status` as `initialStatus` and the `on` of its first status change; Orbit ignores
both for a job that already exists, but requires them.

```
Currículo: ~/OpenBot/Shared/resume/out/Thomás Dixini - Acme Pagamentos - li-4100000001.docx
Ajustes: resumo focado em performance de banco; bullets de SQL primeiro; stack sem SignalR.
Lacunas (não estão no currículo): Kubernetes.
```

Keep the notes at 4000 characters or less: shorten older resume lines before cutting anything else.

### 5. Report to the user

Give the path of the .docx and the changes, in short: what leads the summary, which bullets moved up or
were dropped, and which required skills are missing. Remind the user to open the file in Word, check it, and
export the PDF **with the same name** into `out/`. That PDF is what the `orbit-job-applier` skill sends, and
it only applies to a job once that PDF exists.

## Never

- Add a job, project, title, date, certification, number or skill that is not in `base-resume.json`.
- Edit `base-resume.json`, a `base-resume.<language>.json` or a template. Tell the user what is missing
  instead; only they can add facts. A draft translation goes only to a new `.draft.json` file.
- Write a resume from a base resume the user has not reviewed, or translate one yourself and build from it.
- Send the resume anywhere, or apply to the job. Applying is the `orbit-job-applier` skill's job, and it
  needs the user's approval.
