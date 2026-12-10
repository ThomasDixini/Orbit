# Reading the companies' messages

Each message about an application is one of the kinds below. The kind decides the Orbit update, whether it
needs a reply, and what goes to the user. When a message fits two kinds, use the one further down the table:
an interview invitation that also thanks the user for applying is an interview.

| Kind | How it reads | Move the job to | Reply |
|---|---|---|---|
| **Received** | "Recebemos sua candidatura", "Thank you for applying", an automatic confirmation | nothing | no |
| **In review** | "Seu perfil está em análise", "avançou para a próxima etapa", "we're reviewing" | `inReview` | no |
| **Information asked** | Asks for documents, salary expectation, availability, a portfolio, a question | `inReview` | yes |
| **Assessment** | A test link: Gupy tests, HackerRank, Codility, a take-home, a personality test | `inReview` | no: the user's |
| **Interview** | Invites to a call or an interview, or asks for times | `interview` | yes |
| **Offer** | A proposal with salary, benefits or a start date | `offer` | no: the user's |
| **Rejected** | "Infelizmente", "decidimos seguir com outros candidatos", "unfortunately", "position filled" | `rejected` | optional |
| **Other job** | A recruiter offers a different job | nothing | to the user |
| **Not about the job** | Newsletters, job alerts, marketing from a job site | nothing | no |

Rules for the move:

- Move a job only forward: `applied` → `inReview` → `interview` → `offer`. `rejected` can come from any of them.
  Do not move a job back because of an older message.
- A job already in the status the message implies gets only the note.
- A message from the company's ATS that says nothing new ("lembrete", "complete seu perfil") is **Received**.

## The note

One line per message, starting with `Acompanhamento <day of the message>:`. It says the kind in a few words,
who sent it, and what was done:

```
Acompanhamento 2026-12-08: perfil em análise (e-mail automático da Gupy).
Acompanhamento 2026-12-09: teste técnico na HackerRank até 2026-12-12 (link no e-mail de recrutamento@acme.com.br).
Acompanhamento 2026-12-10: não seguiu no processo (e-mail de Marina, Acme); agradecimento enviado.
```

Never copy into the notes a link with a token, an access code or a password from a message: say where it is.

## Replies

Write as the user, in the language of the message, short and polite: 3 to 6 lines. Greet by first name when
the message is signed. Sign with the user's name (`candidate` in `base-resume.json`) and phone (`contact.phone` in
`application-answers.json`).

- **Interview:** thank them, and offer the times the user gave you in this run, in the time zone of the
  message. Never offer a time the user did not give. When you do not have the user's availability, ask them
  first, before drafting. If the message has a scheduling link (Calendly, Google Calendar, Gupy), do not use it:
  give the link to the user, who picks the time.
- **Information asked:** answer only with `application-answers.json` and the user's own words in this run. Ask
  the user for anything else. Attach nothing: when a document is asked for, tell the user.
- **Rejected:** only when the user wants it. Write 2 or 3 lines: thanks for the time, interest in future
  openings, and, if the user wants, a request for feedback. Never argue or ask them to reconsider.
- **Other job:** do not reply. Give the user the job and the recruiter, so they can hand it to the scout.

## Follow-ups

A follow-up shows interest and asks where the process stands. It never pressures. Write it in the language of
the posting, in 4 to 6 lines:

1. A greeting: the recruiter's first name when the notes have it, otherwise "Olá," or "Hello,".
2. The context: the role, the company, and the day of the application or of the last contact.
3. One sentence on why the user fits: one fact from the base resume that answers a required skill of the job.
4. A question about the next steps or the expected timeline.
5. Thanks, the user's name and phone.

The subject is `Candidatura: <title> - acompanhamento`, or `Application: <title> - follow-up` in English. A
second follow-up is shorter: two lines saying the user is still interested and asking whether the position is
still open.

Do not send a follow-up to a job that is in `offer`. Do not send one to an address that only sent automatic
messages, such as `no-reply@...`: list the job as `noContact` instead.
