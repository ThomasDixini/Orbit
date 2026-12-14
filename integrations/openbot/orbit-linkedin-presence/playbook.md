# LinkedIn playbook

How to write, choose, comment and read the numbers. The goal is that recruiters and engineers who look for the
user's skills find a person with real, specific experience. So everything sounds like the user, says something
concrete, and is true.

## Facts

Everything you write about the user must come from:

- the base resume (`~/OpenBot/Shared/resume/base-resume.json`): jobs, results, projects, skills, studies;
- `ideas.md`: what the user noted down;
- what the user said in this conversation;
- the user's public repositories that the base resume lists.

A number, a result, a tool or a story that is not there does not go in. When a draft needs a detail you do not
have (how long something took, how big the system was), ask the user, or write the post without it. Give an
opinion as an opinion ("Para mim...", "I think..."), never as a fact. Never name clients, internal systems or
numbers of an employer that the base resume does not already show.

## Voice

- First person, the way the user writes. `voice.md` and the user's own last posts on their profile are the
  model. Read them before the first draft of a run.
- Plain words. No buzzwords and no clichés such as "Em um mundo cada vez mais...", "Animado em anunciar" or
  "Game changer".
- No praise of the user by the user ("sou apaixonado por", "expert em").
- At most one or two emojis, and only when the user uses them.

## Posts

**One idea per post.** A lesson, a mistake and what it taught, a decision and its trade-off, a comparison, or a
question to the community.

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

**Links:** only when the post is about the link, such as a repository or an article the user wrote.

**Formats:**

- **Text** is the default.
- **Image:** drawn with `post_image.py` (see "Images"), or a file the user put in `media/`. Describe in the post
  what the image shows.
- **Document** (a PDF carousel) only with a file the user put in `media/`.
- **Poll:** only when the user asks. It has a question and 2 to 4 options, and the question and every option
  are approved like any text.

**Avoid:**

- asking for likes, comments or shares ("comente SIM", "curta se concorda");
- tagging people who are not part of the story;
- "open to work" posts, unless the user asks for one;
- the same topic as a post of the last four weeks.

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

An image post tends to stop the scroll more than text alone. Draw one with `post_image.py` when the idea is a
list of points (a `card`: a title and up to 5 short points) or a small piece of code (`code`: up to 12 lines of
at most 52 characters).

- The text of the image says what the post says, shorter. It follows the same facts rules: no numbers or tools
  the facts do not support.
- The post text still stands alone, and says what the image shows. The post text is checked with
  `post_check.py` as usual.
- The user may replace the image with their own file in `media/`; use that one instead.
- Do not make an image for every post: alternate with text so the profile does not look automated.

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

## Reading the numbers

- **A post's numbers:** open the post on the user's profile (**Atividade** / **Activity** > **Publicações** /
  **Posts**) and choose **Ver análise** / **View analytics**, or the impressions count under the post. Read
  the impressions, reactions, comments and reposts. Read a post's numbers once it is 2 days old, then once a
  week until it is 30 days old.
- **The profile:** `https://www.linkedin.com/dashboard/` shows the profile views and the search appearances.
  Record them as the dashboard shows them, once a week, so the readings compare. LinkedIn states the period
  each number covers.
- **The post's link:** in the post's **...** menu, **Copiar link da publicação** / **Copy link to post**. Pass it
  with `--url` on its first reading.

## What the report teaches

The `engagement` of a post is its reactions, comments and reposts per impression. The impressions show the
reach. Read the report like this:

- **Pillar:** a pillar whose median engagement beats the others' by half or more, with at least 3 posts each,
  gets more turns. It never takes all of them.
- **Format and time:** the same for formats, weekdays and times of day. Move `postDays` or `postTime` only when
  the user agrees.
- **Best posts:** look at the hook, the length and the close of the top posts, and copy what they share, not
  their topic.
- **Profile:** the views and search appearances that grow after posts show the posts help the user to be found.
  Tell the user when they grow or drop for three readings in a row.
- **Comments made:** compare the weeks with more comments by the user with the profile's views. Suggest
  changing `dailyLimits` when the numbers show a difference, and only change them if the user agrees.
