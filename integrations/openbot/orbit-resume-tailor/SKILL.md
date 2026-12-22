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
- **Rewritten for every posting**: the summary and the bullets. Reordering the base bullets is not tailoring:
  the script refuses a resume whose bullets copy the base one or another job's.
- **A bullet is real work, told the way this job wants to hear it.** The user's experience and personality stay
  theirs; the angle, the order, the emphasis and the words are the job's.
- **A skill the user has not used yet: you judge, job by job, whether to show it.** Never by habit. See
  "Skills not used yet" below.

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
only a start: the analysis on the first line of the notes says what the job really needs, and the lists are often
incomplete. **Always open the job's `url` and read the whole posting**: what the
person will do, the must-have and nice-to-have skills, and its wording ("APIs RESTful" versus "APIs REST",
"mensageria" versus "filas"). If the page does not open, search the title and company for the same posting
elsewhere. With no posting to read, there is no resume: say so in the report.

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
  "posting": {
    "title": "Desenvolvedor Backend Pleno",
    "mustHave": ["C#", "APIs RESTful", "SQL Server", "Testes unitários"],
    "niceToHave": ["Kafka", "Docker"],
    "duties": ["Evoluir as APIs de pagamento", "Investigar incidentes em produção", "Otimizar consultas"]
  },
  "summary": "Desenvolvedor Backend **C#** de sistemas em produção: **APIs RESTful**, otimização de **SQL Server** ...",
  "experience": [
    {
      "id": "vms",
      "bullets": [
        { "from": "vms-production-support", "text": "Investigo incidentes do ERP em produção: parto dos logs ..." },
        { "from": "vms-rest-apis", "text": "Transformo regras de faturamento e financeiro em **APIs RESTful** ..." }
      ]
    }
  ],
  "techStack": ["C#", "ASP.NET Core", "Entity Framework Core", "SQL Server"],
  "projects": [
    { "id": "lvsports", "bullets": [{ "from": "lvsports-payments", "text": "Integrei o **Mercado Pago** ..." }] }
  ]
}
```

- **`posting`**: what you read on the job page, in its own words: the title, every must-have and nice-to-have
  skill, and the main duties. The script checks the resume against it, so a short list here gives a weak resume.
- **`summary`**: two or three lines in the posting's language that say why this person fits this job: the kind of
  work the duties describe, with at least three of the must-have skills. Any number in it must exist in the base
  resume.
- **`experience`**: every job of the base resume. Pick the 5 or 6 bullets that answer the duties, the strongest
  answer first. `from` is the bullet's id in `base-resume.json`.
- **`text`**: the bullet rewritten for this posting. For each one, ask *which duty or requirement does this
  answer?* and open with that: the result or the problem first, then how it was done, in the posting's words.
  Keep the fact and its numbers. The same fact has a different angle for each job:

  | The posting cares about | The same race condition fact |
  |---|---|
  | Data quality, integrations | Garanti a **integridade dos dados** quando vários usuários gravam ao mesmo tempo, com controle otimista no EF Core. |
  | High load, performance | Resolvi uma **race condition** crítica entre usuários simultâneos com **concorrência otimista**. |
  | Production support | Diagnostiquei em produção uma inconsistência intermitente e eliminei a causa raiz, sem novas ocorrências. |

- A bullet with only `text` (no `from`) is for work the base resume tells outside the bullets, such as the ERP
  modules in the job's description. It carries **no numbers**.
- **`techStack`**: the job's skills first, in the posting's spelling, then the base skills still relevant. Drop
  what the job ignores.
- **`projects`**: the projects that help this job, with their most relevant bullets. Leave out a project that
  does not help.
- `**bold**` marks words to stand out: the job's key skills and the results. `[label](url)` makes a link.

**Skills not used yet.** For each skill of the posting that the base resume does not show, decide:

- **Is it worth showing?** Yes when the posting leans on it (a duty, a must-have, repeated in the text) and the user
  could speak about it after a few days of study. No when it is one item of a long wish list, or when an honest
  first question would sink the interview.
- **Is it close to something real?** Kubernetes sits next to Docker, Kafka next to RabbitMQ, FastAPI next to
  ASP.NET Core, PostgreSQL next to SQL Server, another language next to C#. If nothing in the base leads to it,
  leave it to the study list. These are examples: judge the pairs yourself.
- **Where does it show best?** In the tech stack; in the summary, when it is the job's main stack ("em transição
  para Python"); or at the end of the bullet whose work leads to it.

Declare each one you show in the text: `"stretch": [{ "skill": "Kubernetes", "from": "Docker", "why": "the job runs
on it; the user deploys containers" }]`. The sentence tells the real work first and then where it leads: "Publiquei
backend, frontend e banco em **containers Docker** na mesma VPS, base direta para **Kubernetes**". It never says
the user ran, built or deployed with that skill: that is the first thing an interviewer digs into, and the script
refuses it. One or two per resume; more reads as a wish list.

A skill of the posting that the base resume does not show goes into the Orbit notes as a **study list**
(step 4), so the user can read up before the interview.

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

- `{"output": ".../out/<name>.docx", "pdf": ".../out/<name>.pdf", "gaps": ["Kafka"]}` means both are built. The
  job is now ready for the `orbit-job-applier` skill. `gaps` are the study list.
- `{"error": "This resume is not written for this job yet. Fix: ..."}` lists everything that makes it generic.
  Rewrite those parts and run again until it passes. Do not swap a word or two to get past it, do not drop a
  skill from `posting` to hide a gap, and never build the file another way.
- `{"error": "..."}` (exit code 2) means nothing usable was built. When the message says Word could not export,
  run it once more (Word may have been busy); if it fails again, tell the user, because no PDF means no
  application. Otherwise the tailoring broke a rule. The message names the value. Fix the tailoring file and run
  it again. The rules:
  - Every job of the base resume is present, and every bullet with a `from` comes from its own job or project.
  - A bullet with only `text` is new and may contain no numbers.
  - A bullet keeps the numbers of its original (no "40%" becoming "60%"), and the summary only uses numbers
    found in the base resume.
  - The `posting` holds its title, at least 3 skills and 2 duties.
  - At least 60% of the bullets, and the first 3, are rewritten; at most half repeat another job's resume.
  - The summary is not the base one and names 3 must-have skills; each must-have skill the base resume tells work
    with is in the summary or a bullet.
  - A skill the base resume does not show is in the summary or a bullet only as a declared `stretch`, tied to real
    work by a phrase such as "base direta para", "em transição para", "mesmos conceitos de" or "estudando".
  - The tech stack is not empty.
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
dropped, and which skills on the resume the user has not used yet (the study list). When the same gap shows up in 3 or more jobs, or is a skill the
user lists in Orbit (`GET /owned-skills`) with no work behind it in the base resume, ask for the real story, once:
"Você já usou RabbitMQ em algum projeto? O que fez com ele?". Their answer is new material for the base resume. The user does not need to
do anything. If they edit the .docx in Word, they save the PDF again with the same name, or ask you to run step
3 with that .docx; the applier always sends the PDF that is in `out/`.

## Never

- Add a job, project, company, title, date, degree, certification or number that is not in `base-resume.json`.
  In the tech stack, skills follow the posting; in the bullets, only work the base resume tells, and stretches
  said as such.
- Edit `base-resume.json`, a `base-resume.<language>.json` or a template. Tell the user what is missing
  instead; only they can add facts. A draft translation goes only to a new `.draft.json` file.
- Write a resume from a base resume the user has not reviewed, or translate one yourself and build from it.
- Send the resume anywhere, or apply to the job. Applying is the `orbit-job-applier` skill's job.
