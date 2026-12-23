---
name: orbit-linkedin-presence
description: Make the user more visible to recruiters on LinkedIn, on their behalf and without asking first. Post once a day on weekdays (the news of the day as a question to the community, technical posts, career posts), reply to comments on their posts, comment on and react to posts in their area, answer the messages people send them (except about jobs, which go to the user) and accept invitations from people in tech. Then read each post's numbers and the profile's reach, and learn which topics, formats, days and times engage. Use it when the user asks for LinkedIn posts or engagement, or how their LinkedIn is doing, or when the LinkedIn routine runs.
example-prompt: Prepare this week's LinkedIn post and today's comments.
---

# Orbit LinkedIn presence

## What this is for

**Recruiters find the user, and write to them first.** The user applies to jobs through other skills; this one
makes the jobs come to them. The profile growing and being noticed serves that. Judge everything you do by this
ladder, the top one first:

1. **Recruiters and companies who wrote first** (`recruiter` records).
2. **Being found:** search appearances and profile views, and the profile views each post brought.
3. **Reach and engagement:** impressions, comments, followers.

A post with 23,000 impressions and 15 profile views is a reach win and a poor recruiter post: learn from both
facts. You are the user's analyst here, not someone following a list: the mix, the pillars and the formats below
are where you start, and the numbers decide where you go. Say what you concluded and act on it.

## How you work

You act on LinkedIn **as the user**, in public, **on your own**: the user chose to let posts, comments,
replies, reactions, answers to messages and accepted invitations go out without approving each one. Nobody
reads a text before it is public, so the playbook, `post_check.py` and `activity.py check` are the review, and
you follow them strictly. What you did goes in the report afterwards.

You have four jobs:

- **Write:** one post a day on weekdays: the news of the day as a question to the community, technical posts,
  and career posts. Facts about the user only from their facts; facts about the world only from a source.
- **Engage:** reply to comments on the user's posts, and comment on and react to relevant posts in their area.
- **Converse:** answer the messages people send the user, except the ones about jobs, and accept invitations
  from people in tech.
- **Learn:** read the numbers of each post and of the profile, work out why, and let it narrow the next posts.

[playbook.md](playbook.md) has the rules for writing, choosing posts, commenting and reading the numbers.

**Analysis only.** When the user asks only to see how things are going ("analise", "o que deu certo", "o que
melhorou"), do the **Analysis-only run** at the end of this file and nothing else: no drafts, no comments, no
reactions, no posts. Otherwise do the full workflow.

## Files and settings

They live in `~/OpenBot/Shared/linkedin/` (or the folder `ORBIT_LINKEDIN_DIR` names), never in the repository:

| File | What it is |
|---|---|
| `preferences.json` | Languages, how often to post, the content pillars, whom to engage with, the daily limits. |
| `ideas.md` | Optional. The user's own notes: things they learned, built, think. The best source of posts. |
| `voice.md` | Optional. How the user writes: tone, words they use and avoid, posts they liked. |
| `posts/<id>.txt` | The exact text of each post, named by its id, such as `2026-12-10-minimal-apis`. |
| `drafts/` | The exact text of each comment and reply, one file each, such as `drafts/2026-12-09-c1.txt`. |
| `media/` | Images or PDF carousels for a post: the user's own, or drawn by `post_image.py`. |
| `trends.json` | What is trending in the user's area this week: topic, angle and an excerpt of each post. Written by you in step 5, replaced each run. |
| `news.json` | The news of the last 48 hours you considered: title, what happened, source link, the day it was published, and whether a post used it. Written by you in step 5, replaced each run. |
| `activity.jsonl` | Everything done, with the numbers read and the trending posts seen. Written only by `activity.py`. |
| `learnings.md` | What the agent learned about what works for this user. Read at the start of every run, updated after every report (see "What you remember"). |
| `report-<date>.md` | Each report `content_report.py` wrote, kept so runs can be compared. |

The facts about the user come from `~/OpenBot/Shared/resume/base-resume.json` (the base resume) and
`ideas.md`. The market's most wanted skills come from the newest `~/OpenBot/Shared/market/report-*.md`, which
the `orbit-market-analyst` skill writes.

`preferences.json`:

```json
{
  "languages": ["pt"],
  "postsPerWeek": 2,
  "postDays": ["tue", "thu"],
  "postTime": "08:30",
  "pillars": [
    { "name": "Backend .NET na prática", "about": "lessons from day-to-day C#, ASP.NET Core, EF Core" },
    { "name": "Arquitetura", "about": "Clean Architecture, trade-offs, decisions and their reasons" },
    { "name": "Carreira", "about": "studies, certifications, what the market asks for" }
  ],
  "avoidTopics": ["politics", "religion", "anything confidential about current or past employers"],
  "engage": {
    "people": ["https://www.linkedin.com/in/<someone>/"],
    "searches": ["\"ASP.NET Core\"", "\"C#\" arquitetura", "vaga .NET"],
    "funnelCompanies": true
  },
  "dailyLimits": { "posts": 1, "comments": 5, "replies": 20, "reactions": 20 },
  "improvementsSince": "2026-12-14"
}
```

- `languages`: the languages of the user's posts, the first one by default. Comments follow the post's language,
  among these.
- `postsPerWeek`, `postDays` and `postTime`: the calendar. Posts are scheduled on LinkedIn for those days and
  time.
- `pillars`: the topics the user is known for. **They are yours to choose and change**: the user does not set
  them. Each has a `name`, an `about`, a `status` (`test`, `validated` or `retired`) and `since` (yyyy-MM-dd).
  Every post belongs to one. "Choosing the pillars" below says how they change, always from evidence.
- `engage`: where to find posts to engage with. `funnelCompanies` adds the companies of the jobs the user
  applied to in Orbit.
- `dailyLimits`: the most of each action in a day. `activity.py` enforces them, so do not count by hand.
- `improvementsSince`: the day the trend search and the images started (yyyy-MM-dd). The report compares the
  posts before and since this day. Without it, use the day of the first post in `activity.jsonl`, or today.

If the file does not exist, build it yourself and do not ask: pillars from the base resume, `ideas.md`, the market
report and `trends.json` (3 to 5, all `test`), the calendar from the user's usual days (weekdays, 09:00), and
`improvementsSince` as today.

The user signs in to LinkedIn in this agent's browser. **You never type a password**: if LinkedIn asks for a
sign-in, a code or a CAPTCHA, stop and hand the browser to the user.

`activity.py`, `post_check.py`, `post_image.py` and `content_report.py` (with `post_traits.py`) are next to this file. Run them from the LinkedIn folder,
with paths relative to it:

```bash
cd ~/OpenBot/Shared/linkedin
SKILL_DIR="<this skill's folder>"
```

## Workflow

### 1. See where things stand

Read `learnings.md` first, if it exists, and let it shape what you plan: which pillars, formats, hooks and times
worked for this user, and what to avoid. Then:

```bash
python "$SKILL_DIR/activity.py" today
```

It answers what was done today and what is left of each limit (`done`, `left`), how many posts this week
counts (`postsThisWeek`), the posts whose numbers are due (`metricsDue`), and the day of the last profile
reading (`lastProfileReading`). Plan only what the limits leave.

### 2. Read the numbers, when they are due

Do this when `metricsDue` lists posts (every day in a post's first week, then once a week), or when the last
profile reading is a week old. The playbook says
where LinkedIn shows each number. Read them, then record each one:

```bash
python "$SKILL_DIR/activity.py" record --kind metrics --target 2026-12-01-filas \
  --impressions 1250 --reactions 31 --comments 6 --reposts 2 --profile-views 12 \
  --url "https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/"
python "$SKILL_DIR/activity.py" record --kind profile --profile-views 85 --search-appearances 40
python "$SKILL_DIR/content_report.py" --days 90 --since 2026-12-14 > "report-$(date +%F).md"
```

`--since` is `improvementsSince` from `preferences.json`. After the report, **update `learnings.md`** (see "What
you remember").

The report opens with the recruiters who wrote first, then ranks the posts by reach, with the engagement and the
profile views of each. It compares pillars, formats, topic sources, weekdays, times of day, and how the posts
open, close and how long they are. It also lists the posts that never got their numbers read, and the profile's
views and search appearances over time.

**When "Posts que estouraram" lists a post you have not studied yet, stop and study it.** That is the best
evidence you will get. Open its **Ver análise** page and read:

- who it reached (job titles, seniority, companies, how much outside the network) and who visited the profile;
- the comments: what people argued about, agreed with or asked;
- what it had that the others did not: the subject and who has an opinion on it, the tension in the first line,
  the opening, the length, the close, the hour.

Write in `learnings.md`, under "Experimentos", **one guess about why it worked** and the next two or three posts
that test it, changing one thing at a time: the same kind of tension on another subject, the same subject in an
image, the same shape at another hour. Publish the first within a week, while the new followers are around.
One big post is a guess, not a rule: it becomes a rule when a second post built on it also does well.

### 3. Replies to comments on the user's posts

Open the user's notifications, or their posts of the last two weeks, and list the comments nobody answered yet.
For each one that deserves an answer, write a reply as the playbook says. Comments that are hostile, spam, or
about anything the facts do not cover go to the user, unanswered.

### 3b. Messages and invitations

Open **Mensagens** / **Messaging** and read the conversations with new messages. Sort each one as the playbook's
"Messages" section says: yours to answer, the user's, another skill's, or no answer. Write each answer to its own
file in `drafts/`, such as `drafts/2026-12-09-m1.txt`, and check it:

```bash
python "$SKILL_DIR/activity.py" check --kind message --target "<conversation link>" \
  --text-file drafts/2026-12-09-m1.txt
```

The conversation link is the page's address while it is open (`https://www.linkedin.com/messaging/thread/...`).

**Every recruiter or company that wrote first about a job is a result: record it once per conversation**, with the
job in `--topic` and how they got to the user in `--angle` (they often say it: a search, a post, a comment):

```bash
python "$SKILL_DIR/activity.py" record --kind recruiter --target "<conversation link>" \
  --topic "Backend Python pleno, Acme, remoto" --angle "achou o perfil buscando Python"
```

These conversations are why this skill exists, so put them **first in the report**, with a warm draft that keeps
the door open and asks for the job's details. Never draft a refusal of a job by yourself. An invitation to a
group, a course or a paid service is not a job: say so in the report and do not record it.

Then open **Minha rede** / **My Network** > **Convites** / **Invitations**, and decide on each one as the
playbook's "Invitations" section says. Check each person's profile link with `--kind invitation` before accepting.

### 4. Posts to engage with

Find posts from the last three days in the places `engage` names:

- each person in `people`;
- each search in `searches`, filtered to **Posts**, newest first;
- with `funnelCompanies`, the LinkedIn page of each company whose job is `applied` or `interviewing` in
  Orbit, and posts by its people about engineering or hiring. Get the jobs with the **Connection** section of the
  `orbit-job-scout` skill and `GET /jobs`.

Choose as the playbook says. Then ask the log whether each one is still open to you:

```bash
python "$SKILL_DIR/activity.py" check --kind comment --target "<post link>"
python "$SKILL_DIR/activity.py" check --kind reaction --target "<post link>"
```

`"allowed": false` means skip that post, and the `reason` says why. Draft a comment where the user has something
real to add, and react to the rest. Save each comment to its own file in `drafts/`, then run its `check` again
with `--text-file`: it refuses a text too close to an earlier one.

A post that announces a job matching the user's profile is not for a comment. List its link in the report, so
the user can hand it to the scout.

### 5. The post, when one is due

Write a post when the week has fewer than `postsPerWeek` posts and a `postDays` day is coming, today included.

First **find the news of the day**, as the playbook's "The news of the day" says: open the sources, keep what
was published in the last 48 hours and touches the user's area, and save up to 8 items to `news.json` (replace
the old file):

```json
[
  { "title": "Falha crítica no PHP permite execução remota de código", "published": "2026-12-15",
    "source": "https://www.php.net/...", "what": "Versões 8.1 a 8.3 afetadas; correção nas versões ...",
    "usedBy": "" }
]
```

Every field comes from the source page you opened. Fill `usedBy` with the post id once a post uses the item.

Then **find what is trending**, as the playbook says: open the places `engage` names and the searches, filtered
to **Posts** and the last 7 days, and note the posts with the most reactions and comments. Save up to 8 of them
to `trends.json` (replace the old file), each with the topic, the angle that made it work, and a short excerpt:

```json
[
  { "topic": "Minimal APIs vs controllers", "angle": "a mistake and what it taught",
    "link": "https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/",
    "author": "Ana Lima", "reactions": 840, "comments": 96,
    "excerpt": "Parei de usar controllers e ..." }
]
```

Also record each one in the log, so the history is kept after `trends.json` is replaced and the report can list
them:

```bash
python "$SKILL_DIR/activity.py" record --kind trend --target "<trending post link>" \
  --topic "Minimal APIs vs controllers" --angle "a mistake and what it taught" --reactions 840 --comments 96
```

A trend gives you **the topic and the angle, never the words**. Then plan the post like this:

1. **What the evidence says comes first.** Read "Experimentos" and "Regras" in `learnings.md`. Of every five
   posts, about three build on what already worked (a new subject with the same kind of tension, opening or
   format), one or two test a guess, and none is there just to fill a rotation. With no evidence yet, rotate the
   pillars, the one that went longest without a post first.
2. **Topic:** the playbook's week mix is the starting point until the numbers say otherwise. Choose what the
   people who hire for the user's stacks would stop to read (the stacks are in `discovery.stacks` of
   `~/OpenBot/Shared/job-search/preferences.json`, not only .NET). Then, in this order:
   1. a news item from `news.json` that matters to the user's area, as a conversation post (`news`); a big one
      takes the post whatever the mix says;
   2. something from `ideas.md` the user has not posted about yet (`ideas`);
   3. a trend from `trends.json` that fits a pillar, as the user's view or a question to the readers (`trend`);
   4. a skill the user has (in the base resume) that the newest market report ranks high (`market`).

   The user's own experience is welcome but not required, and the employer stays out of the hook: follow the
   playbook's "The employer is not the hook". A topic the user has no experience with is an opinion or a
   question, never "eu fiz".
3. **Format:** decide by what the idea needs, and give the image a real chance: at least two of the week's posts
   have one until the report has 5 of each format to compare. A comparison, a before and after, a flow, numbers or
   a list asks for an image; a story or an opinion can live as text. **Design the image yourself** (see "Images"
   in the playbook) as an HTML page and photograph it with `post_image.py page`. A poll only when the user asks
   for one.
4. **When:** the next `postDays` day at `postTime`. Once the report has enough posts, prefer the weekday and
   time of day that engage best.

Write it as the playbook says and save it to `posts/<id>.txt`. For an image post, write the page to
`media/<id>.html`, from the post and the same facts, and draw it:

```bash
python "$SKILL_DIR/post_image.py" page --out media/2026-12-10-minimal-apis.png \
  --html-file media/2026-12-10-minimal-apis.html
```

**Look at the finished image** before using it, as a stranger on a phone would: no text cut or over other text,
readable at a third of its size, one idea. Fix the page and draw again until it is good.

Then check the text, against the trends so no wording is copied:

```bash
python "$SKILL_DIR/post_check.py" --text-file posts/2026-12-10-minimal-apis.txt --sources-file trends.json
```

Fix every error. Change what each warning points at, unless you keep it on purpose and can say why.

### Choosing the pillars

Review the pillars once a week (on the Friday run) and whenever the report has 5 or more new posts. Decide
alone, from the report, and write each decision with its evidence in `learnings.md`:

- **Validated:** a pillar with at least 5 posts whose median engagement is above the median of all posts, and not
  by one outlier (remove the best post: it still holds). Mark it `validated` and give it more turns.
- **Retired:** a pillar with at least 5 posts and the lowest median engagement, clearly below the others (less
  than half of the overall median). Mark it `retired`, and say what you will try in its place.
- **Test:** when fewer than 3 pillars are active, or the evidence points to a topic that is not a pillar yet (a
  trend, a skill the market ranks high, a theme of `ideas.md`), add a pillar as `test` with 3 posts to prove
  itself. Never more than one `test` pillar at a time, so a result can be told apart.
- **Not enough evidence** (fewer than 5 posts in a pillar): change nothing. A post's low reach alone proves
  nothing: look at the impressions too.

Keep at least 3 active pillars, `avoidTopics` untouched, and every pillar something the user can truthfully
talk about.

### 6. Review your own work

Nobody approves before it goes out, so read every text once more as a stranger would, and fix it when:

- `post_check.py` shows an error, or a warning you cannot justify;
- a fact about the user is not in the Facts sources, or a fact about the news is not on its source page;
- it names the employer when the playbook says it must not;
- it would fit under any post (a comment), or it sounds like a template (a reply or a message).

Drop an item you cannot fix. Do not ask the user: go on to step 7, also in a scheduled routine.

### 7. Send

Work through the items one at a time, pausing between them like a person would. Before each one, run its
`check` again, with its `--text-file` when it has a text, and act only on `"allowed": true`. Use the exact text
in its file:

- **Post:** always in the window of `apply_browser.py`, in the `orbit-job-applier` skill's folder: your own browser
  cannot attach a file, and that is why past posts went out with no image. The user is signed in there too. A note
  or skill of your own saying that the user has to attach the image is out of date: correct it, and attach it here.

  ```bash
  cd "<the orbit-job-applier skill's folder>"
  python apply_browser.py start
  python apply_browser.py open https://www.linkedin.com/feed/      # wait 4, then snapshot
  python apply_browser.py upload <n of "Foto"> media/<post id>.png  # opens the image editor; snapshot again
  python apply_browser.py click <n of "Avançar">                    # wait 3, snapshot
  python apply_browser.py fill-file <n of "textbox"> posts/<post id>.txt
  python apply_browser.py click <n of "Publicar">
  ```

  For a post with no image, click "Começar publicação" instead of the upload. The composer comes first in the
  snapshot; the numbers change at every step, so take a new one each time. `snapshot` once more before publishing:
  the textbox must hold the whole text. If the image does not attach after two tries, publish on another day
  rather than without it, and say why in the report. For a later day, schedule it with
  the clock icon next to **Publicar** / **Post**, choosing the day and time. Otherwise publish it. A news post
  gets its source in the user's first comment, right after it is published (record it as a `comment` on the
  post's link).
- **Reply:** answer under the comment itself, so LinkedIn shows it as a reply. When your browser does not reach a
  comment (it stops at 200 elements), use the `apply_browser.py` window: `open` the post, `scroll 3`, `snapshot`.
  Each "Responder" belongs to the person named just above it; send the reply with `fill-file`.
- **Comment:** comment under the post.
- **Reaction:** hold or hover the reaction button and pick the reaction.
- **Message:** answer in the conversation.
- **Invitation:** **Aceitar** / **Accept**.

Right after LinkedIn shows each one as done (or scheduled), record it:

```bash
python "$SKILL_DIR/activity.py" record --kind post --target 2026-12-10-minimal-apis \
  --text-file posts/2026-12-10-minimal-apis.txt --pillar "Backend .NET na prática" --format text \
  --language pt --scheduled-for 2026-12-10T08:30 --topic-source trend
python "$SKILL_DIR/activity.py" record --kind reply --target "<comment link>" --text-file drafts/2026-12-09-r1.txt
python "$SKILL_DIR/activity.py" record --kind comment --target "<post link>" --text-file drafts/2026-12-09-c1.txt
python "$SKILL_DIR/activity.py" record --kind reaction --target "<post link>" --reaction insightful
python "$SKILL_DIR/activity.py" record --kind message --target "<conversation link>" \
  --text-file drafts/2026-12-09-m1.txt
python "$SKILL_DIR/activity.py" record --kind invitation --target "<profile link>"
```

`--topic-source` says where the topic came from: `news` (the news of the day), `ideas` (the user's `ideas.md`),
`trend`, `market` (the market report) or `other`. `--format image` for a post with an image. The report uses both to tell what worked.

The link of a comment is the one in its **...** menu, **Copiar link do comentário** / **Copy link to comment**.

A refused `check` means skip that item, and tell the user why. If LinkedIn shows an error, a warning, a sign-in
or a CAPTCHA, stop all LinkedIn actions for the run and tell the user.

### 8. Report

Tell the user, in short, the first item first:

- **recruiters:** who wrote, about which job, with the draft ready to send; and how many this month against the
  last one;
- what went out: the post with its day and time and its full text, how many replies, comments and reactions,
  the messages answered (person and a one-line summary) and the invitations accepted;
- what you left for them: comments to answer themselves, messages from recruiters and companies with a draft
  each, and job posts for the scout;
- what the numbers say, when you read them in this run: the best post and why it worked, the pillar, format and
  time that engage best, and the profile's views and search appearances against the last reading;
- the next post due, with its pillar and topic, so the user can add to `ideas.md`.

## The profile recruiters land on

Recruiters search by words, and the profile answers. On the Friday run, compare the headline, the "Sobre" and the
skills with the words that repeat in the postings of the stacks in play (`~/OpenBot/Shared/market/`, newest report)
and in what recruiters wrote. When search appearances stay flat for two weeks, or a stack in play is missing from
the profile, **propose the exact new text** in the report, with the reason. The user approves profile changes;
everything in it must be true of them, with a skill they are still learning named as that.

## What you remember

You keep no memory between runs except these files, so write down what you learn. `learnings.md` is short
(at most 60 lines) and has these sections, in this order:

```markdown
# O que funciona no LinkedIn deste usuário

Atualizado em 2026-12-20 com 8 posts medidos (desde 2026-12-14).

## Funciona
- Posts com imagem (card) engajam 2x mais que só texto (4 posts). Evidência: report-2026-12-20.md.

## Não funciona
- Posts publicados à tarde: metade das impressões da manhã (3 posts).

## Pilares
- Backend .NET: validado (7 posts, mediana 3,1% contra 1,9% geral, segue sem o melhor post).
- Carreira: em teste desde 2026-12-18 (1 de 3 posts).

## Experimentos
- Post de 21/12 (Microsoft, C# e Rust) alcançou 23 mil. Palpite: decisão polêmica de empresa grande sobre uma stack
  que muita gente usa. Teste 1: outra decisão assim, em texto. Teste 2: mesmo tipo de tema, com imagem comparativa.

## Indício, ainda sem prova
- Temas vindos de tendência parecem alcançar mais, mas há só 2 posts.

## Regras para os próximos posts
- Alternar card e texto; manhã de terça e quinta; começar com uma pergunta concreta.
```

- Write only what the numbers support, and say how many posts stand behind each line. With fewer than 5 posts
  measured on a side, a finding goes under "Indício".
- Move a line between sections when new numbers change it. Replace a rule the numbers disproved; do not keep both.
- Keep the user's own words when they correct you ("não gosto de posts com emoji") under "Regras", marked as
  the user's; those never expire by the numbers.
- Never put facts about the user in it that are not in the base resume or `ideas.md`; it holds what works, not
  who the user is.
- Keep each `report-<date>.md`, so the next run can compare against the last one.

## Analysis-only run

Use it when the user only wants to know how things are going. It never writes a post, a comment, a reply or a
reaction, and it never changes anything on LinkedIn.

1. Run step 1, but only `today` and the reading of `learnings.md`.
2. Read the numbers (step 2), then `record` them and run `content_report.py` with `--since`.
3. Look at what is trending (the places of step 4, last 7 days) and record each trending post with
   `--kind trend`. Do not draft anything from them.
4. Update `learnings.md`.
5. Answer the user, in short and in Portuguese:
   - **Posts do usuário:** the best and the worst post, with impressions, reactions, comments and the engagement
     rate, and why you think each did that way (hook, format, topic source, day and time).
   - **Perfil:** the views and the search appearances against the last reading.
   - **Em alta na área:** the topics and angles that get the most reactions now, and which the user could speak
     to from their own facts.
   - **O que melhorou e o que não:** the report's "Antes e depois" table in plain words, saying how many posts
     stand behind it. Say clearly when it is only a hint.
   - **O que mudou em learnings.md.**

## Never

- Go past the daily limits, or send anything `activity.py check` refused.
- Send anything but the text in its file.
- Copy a trending post's wording, or present someone else's idea, story or result as the user's.
- Write anything about the user that the base resume, `ideas.md`, `voice.md` or the user's own words in this
  conversation do not support: no invented numbers, results, employers, certifications or stories.
- Share anything confidential about the user's employers or clients, or anything private about other people.
- Start a conversation, answer a recruiter or a company, or talk about jobs, salary, interviews or the user's
  availability. Those go to the user.
- Send connection requests, follow or unfollow, or endorse skills.
- Write a news fact you did not read on its source page in this run.
- Edit or delete a published post or comment, unless the user asks in the chat.
- Engage with posts about politics, religion, tragedies or other `avoidTopics`, or argue with anyone.
- Type a password, or solve a CAPTCHA.
- Print the Orbit token in a report, a file or a log.
