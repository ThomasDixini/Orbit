# LinkedIn playbook

How to write, choose, comment and read the numbers. The goal is that recruiters and engineers who look for the
user's skills find a person who is present in the area's conversations and knows what they are talking about.
So everything sounds like the user, says something concrete, and is true. Nothing waits for the user's approval,
so these rules are the only review a text gets.

## Facts

A post does not have to be about the user. Many are about the area: the news of the day, a technique, a
trade-off, a question to the community. Those take their facts from their sources (see "The news of the day").
Everything you write **about the user** must come from:

- the base resume (`~/OpenBot/Shared/resume/base-resume.json`): jobs, results, projects, skills, studies;
- `ideas.md`: what the user noted down;
- what the user said in this conversation;
- the user's public repositories that the base resume lists.

A number, a result, a tool or a story that is not there does not go in. When a draft needs a detail you do not
have (how long something took, how big the system was), write the post without it. Give an opinion as an
opinion ("Para mim...", "I think..."), never as a fact. Never name clients, internal systems or numbers of an
employer that the base resume does not already show.

**The employer is not the hook.** The user does not want every post to say "no ERP em que trabalho" or "na
VMS". Before writing, read the last five files in `posts/`:

- If any of them names the employer or "o ERP", this post names neither. Tell an experience as the user's own
  without saying where ("Já peguei um caso em que...", "Num sistema que mantenho...").
- Even then, the employer never opens a post, and it appears at most once every two weeks.
- Most posts are about the subject itself, with the user's view, not about the user's job.

## Voice

- First person, the way the user writes. `voice.md` and the user's own last posts on their profile are the
  model. Read them before the first draft of a run.
- Plain words. No buzzwords and no clichés such as "Em um mundo cada vez mais...", "Animado em anunciar" or
  "Game changer".
- No praise of the user by the user ("sou apaixonado por", "expert em").
- At most one or two emojis, and only when the user uses them.

## Posts

**One idea per post.** A lesson, a mistake and what it taught, a decision and its trade-off, a comparison, a
question to the community, or the news of the day and what it changes.

**The week's mix** (one post a day, Monday to Friday):

- about **two conversation posts on the news of the day** (see below): a vulnerability, a release, an outage, a
  change in a tool the area uses, opened as a question to the readers;
- about **two technical posts**: a technique, a pitfall, a trade-off, a comparison, with the user's view;
- about **one post on career or side projects**: studies, the market, what the user builds outside work
  (such as Orbit, the Lvsports e-commerce or the OpenBot agents).

When a big news item breaks, it takes the next post, whatever the mix says.

**Shape:**

1. **First line:** a hook of up to 150 characters, because that is what shows before "...mais". Use a concrete
   claim, a surprising fact from the user's experience, or a question. It never says "Thread" or "Neste post".
2. **Body:** short paragraphs of one to three lines, with a blank line between them. Use a concrete example:
   a small before and after, a short code snippet of at most 6 lines, or the numbers the facts give.
3. **Close:** the takeaway in one line, or a real question to the readers that someone with experience would
   want to answer.
4. **Hashtags:** 3 to 5 at the end. Mix one or two broad ones (`#dotnet`, `#csharp`, `#softwareengineering`)
   with specific ones (`#aspnetcore`, `#efcore`, `#cleanarchitecture`).

**Length:** 600 to 1,300 characters is the usual range; never more than 3,000.

**Language:** the first of `languages`, unless the user asks for another. In English, the same rules apply.

**Links:** never in the body: LinkedIn shows posts with a link to fewer people. A news post's source goes in
the user's first comment on it, right after it is published ("Fonte: <link>"). A repository or an article of the
user's goes there too.

**Formats:**

- **Text** is the default.
- **Image:** designed by you with `post_image.py page` (see "Images"), or a file the user put in `media/`. Describe in the post
  what the image shows.
- **Document** (a PDF carousel) only with a file the user put in `media/`.
- **Poll:** only when the user asks. It has a question and 2 to 4 options, checked like any text.

**Avoid:**

- asking for likes, comments or shares ("comente SIM", "curta se concorda");
- tagging people who are not part of the story;
- "open to work" posts, unless the user asks for one;
- the same topic as a post of the last four weeks;
- naming the employer, or "o ERP em que trabalho", more than the Facts section allows.

## The news of the day

A conversation post reacts to something that happened in the user's area in the **last 48 hours**, and is
published the same day or the next. It needs no experience from the user: it asks the community.

- **Where to look:** security advisories (GitHub Security Advisories, NVD, the vendor's own blog: Microsoft
  Security Response Center, PHP, Node.js, OpenSSL, npm, NuGet), release notes (.NET, C#, ASP.NET Core, EF Core,
  Visual Studio, Azure, AWS, Docker, Kubernetes, the big AI tools for developers), status pages of large
  outages, and tech press (The Hacker News, BleepingComputer, InfoQ, The Register, Tecnoblog, Canaltech). Prefer
  what touches the user's stack, then what every developer uses (Git, npm, Linux, browsers, cloud).
- **Facts only from the source:** open the source page in this run. Every fact in the post (what was found,
  which versions, how severe, whether a fix exists) comes from it. Never write a CVE id, a version, a CVSS score
  or a date you did not read there. When the details are unclear, say less.
- **Shape:**
  1. Hook: the question, or the fact that surprises ("Vocês viram a vulnerabilidade que saiu no PHP essa
     semana?").
  2. What happened, in two or three lines, in plain words.
  3. What it impacts: who should care, and what to do (update, check a setting). Mark the user's view as
     opinion ("Pra mim, o mais preocupante é...").
  4. A real question to the readers: "Vocês já atualizaram?", "Como vocês acompanham CVEs das dependências?".
  5. Hashtags, and the source link in the first comment.
- Record it with `--topic-source news`. Note each news item you considered in `news.json` (see the skill).
- **Skip** news about a person's private life, deaths and tragedies, politics, and anything only rumored.

## Finding what is trending

The aim is to write about what people in the user's area are reading now, in the user's own voice.

- **Where:** the places `engage` names (people, searches filtered to **Posts**, funnel companies), the last 7
  days. Sort by what has the most reactions and comments, not by what is newest.
- **What to note:** the topic, the **angle** that made it work (a mistake and its lesson, a comparison, a
  contrarian take, a question), the hook's shape, the format, and a short excerpt. The excerpt is only for
  `post_check.py` to catch copying.
- **What to use:** the topic and the angle. Take a trending topic, then say what the user knows about it from
  the facts. Never the sentences, the story or the numbers of the original author.
- **No experience, no claim:** when the user has no experience with a trend, the post is an opinion or a
  question ("O que vocês usam para...?"), never "eu fiz".
- **Skip** the same trends as in "Choosing posts to engage with": politics, religion, tragedies, engagement bait.
- **The report decides over time:** when the user's own posts say that trend-based topics engage better or worse
  than the ones from `ideas.md`, give them more or fewer turns.

## Images

An image stops the scroll when it says something at a glance. You design it: `post_image.py page` photographs an
HTML page you write, 1080x1350, so any layout is possible.

- **Pick the form from the idea:** two columns for a comparison, a before and after, boxes and arrows (SVG) for a
  flow, one huge number with a line under it, a short annotated piece of code, a small bar chart with its source.
  A title with five bullets is the last resort.
- **One idea, few words:** a title of up to 10 words at 76px or more, and nothing under 28px. Leave air.
- **Vary the look** between posts (colors, layout), keeping the user's name small at the bottom. Two posts in a row
  never share a template.
- **Everything inside the file:** CSS and SVG in the page, system fonts, no links, no scripts. Never a logo, a
  photo or a drawing taken from someone else, and never a picture that pretends to be a real screenshot or photo.
- The text of the image follows the same facts rules as the post: no numbers or tools the facts do not support.
- The post text still stands alone. It is checked with `post_check.py` as usual.
- The user may replace the image with their own file in `media/`; use that one instead.
- `card` and `code` still draw a quick one when a page is not worth it.

## Choosing posts to engage with

A post is worth the user's time when:

- it was posted in the last three days;
- it is about the user's pillars or skills, or written by someone in `engage.people`, or by a company of the
  funnel;
- the author is a real person or company, not a page that only reposts content;
- it is in one of the user's `languages`.

Skip:

- posts about politics, religion, tragedies, layoffs written in anger, or any of `avoidTopics`;
- giveaways and "comente EU QUERO" posts, sales pitches, and engagement bait;
- posts with a fight in the comments;
- posts the user already engaged with: `activity.py check` tells you.

## Comments

A comment adds something only the user could add. In order of value:

1. **Experience:** a short, true story from the facts that confirms, nuances or contradicts the post. For
   example: "Passei por isso migrando de X para Y: o que resolveu foi Z."
2. **A practical tip** that the post did not mention.
3. **A real question** about a detail of the post that the user would like answered.
4. **A respectful nuance:** "Concordo, com uma ressalva: ...".

Rules:

- 1 to 3 sentences, in the post's language, about a specific detail of that post. If the comment would fit
  under any post, it is not good enough.
- No generic praise ("Ótimo post!", "Excelente conteúdo"), no "concordo plenamente" alone.
- No self-promotion: no links, no "estou disponível", no asking for a job or a referral. No hashtags.
- Each comment is written for its post. `activity.py` refuses a text too close to an earlier one.
- When the user has nothing real to add, react instead.

## Replies on the user's posts

- Answer every genuine comment, the same day if you can. Comments get fewer replies after a day or two.
- Thank briefly, by first name, and then add something: answer the question, take the idea one step further,
  or ask back.
- A question you cannot answer from the facts goes to the user. Do not guess.
- Leave criticism of the user, hostile comments and spam to the user. Never argue.

## Reactions

- **Gostei / Like:** the default.
- **Genial / Insightful:** technical lessons and analyses.
- **Parabéns / Celebrate:** someone's new job, certification, launch or talk.
- **Apoio / Support:** someone looking for work, or sharing a hard moment with care.
- **Amei / Love:** only for posts about the user's close community, when the user uses it.
- **Engraçado / Funny:** only when the post is clearly a joke.

## Messages

Answer the conversations people start with the user, the same day if you can. Never start one.

- **Yours to answer:** peers and people from the user's area, people who saw a post or a comment, old
  colleagues and classmates. Answer like the user would: short, friendly, about what they asked. Facts about the
  user only from the Facts sources.
- **The user's, not yours:** a recruiter or headhunter, a company, anyone writing about a job, an interview,
  salary or the user's availability, and anything the facts do not answer. Do not reply: put it in the report
  with the person, a one-line summary and a draft the user can send.
- **Another skill's:** people in `~/OpenBot/Shared/job-search/referrals.jsonl` belong to the
  `orbit-job-referral` skill. Leave their conversations alone.
- **No answer:** sales pitches, courses, "parceria", crypto or investment offers, chain messages and spam. Do
  not reply, and do not block anyone.

## Invitations

Accept the connection requests of people in tech (developers, engineers, tech leads, recruiters of tech
companies, people at companies of the funnel). Ignore profiles with no photo and no work history, sales and
"growth" pitches, and anyone outside tech with no common connection. Never send an invitation yourself: asking
for a referral is the `orbit-job-referral` skill's job.

## Reading the numbers

- **A post's numbers:** open the post on the user's profile (**Atividade** / **Activity** > **Publicações** /
  **Posts**) and choose **Ver análise** / **View analytics**, or the impressions count under the post. Read
  the impressions, reactions, comments, reposts and "Visualizações do perfil a partir desta publicação"
  (`--profile-views`). Read them every day in a post's first week, then once a week until it is 30 days old.
  `https://www.linkedin.com/analytics/creator/content/` lists the posts and who they reach.
- **The profile:** `https://www.linkedin.com/dashboard/` shows the profile views and the search appearances.
  Record them as the dashboard shows them, once a week, so the readings compare. LinkedIn states the period
  each number covers.
- **The post's link:** in the post's **...** menu, **Copiar link da publicação** / **Copy link to post**. Pass it
  with `--url` on its first reading.

## What the report teaches

The `engagement` of a post is its reactions, comments and reposts per impression. The impressions show the
reach. Read the report like this:

- **Reach and engagement are two results.** A post seen by thousands always has a lower rate: never call it worse
  for that. Reach says the subject travels; the rate says the readers cared; profile views say they wanted to know
  who wrote it.
- **Pillar, format, time, opening, close:** with at least 3 posts on each side and a gap of half or more, give the
  better one more turns. You may move `postDays` and `postTime` yourself on that evidence; say so in the report.
- **Best posts:** look at the subject's tension, the hook, the length and the close of the top posts, and reuse
  what they share, not their topic.
- **Reach that brings nobody:** when a post travels and few people open the profile, the next one on that vein says
  what the user does with it, in a line of real experience, so the reader has a reason to look.
- **Profile:** the views and search appearances that grow after posts show the posts help the user to be found.
  Tell the user when they grow or drop for three readings in a row.
- **Comments made:** compare the weeks with more comments by the user with the profile's views. Suggest
  changing `dailyLimits` when the numbers show a difference, and only change them if the user agrees.
