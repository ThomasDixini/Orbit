# Where applications happen

Each job's `url` is where the scout found it. The posting tells you the channel: its own apply button, a link
to the company's site, or an e-mail address. The channel names below are the ones `apply.channels` uses.

| Channel | How you recognize it | Account |
|---|---|---|
| `linkedIn` | "Candidatura simplificada" or "Easy Apply" on LinkedIn | The user's LinkedIn |
| `indeed` | "Candidatar-se agora" or "Apply now" that opens Indeed's own form | The user's Indeed |
| `glassdoor` | "Candidatura rápida" or "Easy Apply" on Glassdoor | The user's Glassdoor or Indeed |
| `gupy` | The posting lives on `<company>.gupy.io` | The user's Gupy |
| `companySite` | The apply link leads to the company's careers page or an ATS (table below) | Depends on the ATS |
| `email` | The posting asks for the resume by e-mail | None; `send_application.py` |

A plain "Candidatar-se", "Apply" or "Apply on company site" button on a job site sends candidates elsewhere:
follow it, see where it lands, and use that channel. If it lands on a site that is not in `apply.channels`,
the job goes to the "apply yourself" list with the link.

## Every channel

- Before applying, the posting must still be open, and the site must not show that the user already applied
  ("Candidatura enviada", "Applied", "Você já se candidatou").
- Every playbook below is worked in the browser of `apply_browser.py`, the only one that can attach a file; "upload"
  means its `upload` command.
- The resume is always **this job's PDF** from `~/OpenBot/Shared/resume/out/`. Remove or replace any resume
  the site preselects.
- Answers follow step 4 of the skill: every question gets an answer, and a missing one is decided and recorded,
  never a reason to leave the job.

## linkedIn: Easy Apply

1. Click **Easy Apply**. The form has several pages; answer each one, then "Next".
2. On the resume page, upload this job's PDF and select it. LinkedIn preselects the last resume used, and an
   application saved halfway forgets the upload: check which resume radio is `(checked)` every time.
3. The review page lists everything: check it, then **Submit application**. Leave "follow the company" as
   LinkedIn sets it.

The pages after the first one only show after answering, so new questions surface while applying: answer each
as step 4 says and go on.

## indeed: Indeed's own form

1. **Candidatar-se agora** / **Apply now** opens the form, often on `smartapply.indeed.com`.
2. On the resume step, choose to upload a file and use this job's PDF, not the Indeed profile resume.
3. Answer the employer's questions, review, and submit. Indeed shows "Sua candidatura foi enviada" or
   "Your application has been submitted".

## glassdoor: Glassdoor's own form

Glassdoor's quick apply often hands over to Indeed's form: follow the `indeed` steps. When it opens the
employer's site instead, use `companySite`.

## gupy: Gupy

1. The posting is on `<company>.gupy.io/jobs/<number>`. Click **Candidatar-se**. Gupy needs the user signed
   in; if it asks to sign in or create an account, the job goes to the "needs your sign-in" list.
2. Gupy fills personal data from the user's Gupy profile. Check it against `application-answers.json` and
   tell the user about any difference; do not change the profile.
3. Where the form takes a resume, upload this job's PDF.
4. Answer the company's questions ("perguntas da empresa").
5. **Tests** ("testes", "teste de perfil", "teste de inglês", "teste de lógica") are the user's: stop there
   and list the job with the link, so the user takes the test and finishes the application.
6. Finish when Gupy shows the application as sent ("Candidatura finalizada" or similar).

## companySite: careers pages and ATS forms

Recognize the ATS by the address the apply link lands on:

| ATS | Address | Account | Form |
|---|---|---|---|
| Greenhouse | `job-boards.greenhouse.io`, `boards.greenhouse.io`, or `gh_jid=` on the company's site | No | One page |
| Lever | `jobs.lever.co/<company>/<id>/apply` | No | One page |
| Ashby | `jobs.ashbyhq.com/<company>/<id>/application` | No | One page |
| Workable | `apply.workable.com` | No | One page |
| SmartRecruiters | `jobs.smartrecruiters.com` | Usually no | A few pages |
| Recruitee, Teamtailor, BambooHR | `*.recruitee.com`, `*.teamtailor.com`, `*.bamboohr.com` | No | One page |
| Workday | `*.myworkdayjobs.com` | **Yes** | Several pages |
| iCIMS, Taleo, SuccessFactors | `*.icims.com`, `*.taleo.net`, `*.successfactors.com` | **Yes** | Several pages |
| Vagas.com, Catho, InfoJobs | `vagas.com.br`, `catho.com.br`, `infojobs.com.br` | **Yes** | Several pages |

- **One-page forms** without an account: read every field during the check (step 2), so the questions and
  answers are known before you start typing. Upload the PDF first: some forms fill name and e-mail from it;
  check what they filled.
- **Sites with an account:** apply only when the agent's browser is already signed in. Otherwise the job goes
  to the "needs your sign-in" list.
- **An ATS not in the table:** a one-page form without an account follows the one-page rules. Anything else
  goes to the "apply yourself" list.
- Optional fields (cover letter, "how did you hear about us", website) stay empty unless the answers file has
  a value. "How did you hear about us" may be answered with the site where the scout found the job.

## email: e-mail applications

**When.** The posting says to send the resume to an address: "envie seu currículo para", "candidaturas
para", "send your CV/resume to", "apply by e-mail". Use only the address the posting gives for applications.
Never use an address found anywhere else, such as a general contact on the company's site.

**The draft.** Write it in the posting's language, as the user, in 4 to 6 short lines:

1. Greeting: the recruiter's name if the posting gives one, else "Olá," or "Hello,".
2. The role: its title, and where the user saw it.
3. One or two sentences on why the user fits, using only facts from the base resume that answer the job's
   required skills. No skill, number or claim that is not in the base resume.
4. "Segue meu currículo em anexo." or "My resume is attached."
5. Sign-off with the user's name, phone and LinkedIn from `application-answers.json`.

Subject: the format the posting asks for, if it gives one (for example "Vaga 123 - Nome"). Otherwise
`Candidatura: <title> - <name>`, or `Application: <title> - <name>` in English.

**Sending.** Save the text, exactly, to
`~/OpenBot/Shared/resume/mail/<job id>.txt`. Check first, then send:

```bash
python "<this skill's folder>/send_application.py" --job-id li-4100000001 \
  --to vagas@acme.com.br --subject "Candidatura: Desenvolvedor .NET - <name>" \
  --body-file mail/li-4100000001.txt --attachment "out/<name> - Acme Pagamentos - li-4100000001.pdf" \
  --from-address "<contact.email>" --from-name "<name>" \
  --password-file "<path of the GMAIL_APP_PASSWORD key file>" --dry-run
```

Run it again without `--dry-run` to send. Paths are relative to the resume folder, and the script refuses
anything outside it. It prints one JSON line:

- `{"checked": {...}}`: the dry run passed. `"alreadySent": true` means this job was already e-mailed: do not
  send.
- `{"sent": {...}}`: sent from the user's Gmail, which keeps a copy in Sent. The job is now in
  `sent-log.jsonl` and can never be e-mailed again.
- `{"error": "..."}` (exit code 2): nothing was sent. The message says why. "refused the sign-in" means the
  app password is wrong or was revoked: stop e-mailing for this run and tell the user.
