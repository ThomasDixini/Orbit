---
name: orbit-career-radar
description: Show the user where the software job market is moving, beyond their current stack. Which roles are appearing or growing (AI Engineer, Forward Deployed Engineer and others), what each one asks, how well the user fits, how recruiters name and search for developers, and how to position the user's profile. Use it when the user asks what jobs are emerging, where to aim next, how to position themselves, or when the career radar routine runs.
example-prompt: What roles are growing, and which ones could I aim for?
---

# Orbit career radar

`orbit-job-scout` finds jobs for what the user already is. You find out what they could become. So you never
filter by the user's stack when measuring the market.

You only read: you apply to nothing, send nothing and publish nothing. Changes to the resume, the LinkedIn
profile or the scout's preferences are proposals until the user approves them in the chat.

## Files

`~/OpenBot/Shared/job-search/radar/` (or the folder `ORBIT_RADAR_DIR` names): the fetched months,
`counts.jsonl`, the report and `roles.json`. Orbit calls use the **Connection** section of `orbit-job-scout`.

## Workflow

### 1. Fetch the sample

```bash
python "<this skill's folder>/radar_fetch.py" --months 12
```

These are the monthly "Who is hiring?" threads on Hacker News: hundreds of companies, mostly startups outside
Brazil, where new titles show up early.

### 2. Count each role on the job sites

In the browser, search LinkedIn jobs for each role below, in quotes, posted in the last month, once for
`Brasil` and once for remote worldwide (`Remote`). Read the total the site shows and record it:

```bash
python "<this skill's folder>/radar_counts.py" --role "AI Engineer" --where Brasil --count 1240
```

Roles: AI Engineer, Forward Deployed Engineer, Product Engineer, Backend .NET, Full Stack, Platform Engineer,
Solutions Engineer, and the new titles the report lists. Always search a role with the same words, or the
history means nothing. Skip a site that asks for a sign-in, a code or a CAPTCHA, and say so.

### 3. Write the report

```bash
curl -s -H "Authorization: Bearer $ORBIT_TOKEN" "$ORBIT_API_URL/owned-skills" > owned-skills.json
python "<this skill's folder>/radar_report.py" --owned owned-skills.json
```

When the report lists a new title that is a real role, add it to `roles.json`
(`{"Context Engineer": ["context engineer"]}`) and run the report again.

### 4. See how companies ask for these roles

For the two or three roles with the best mix of growth and fit, open five recent postings of each on LinkedIn.
Note the titles used, the words repeated in the requirements, the seniority asked, and whether candidates in
Brazil are accepted. Those words are what recruiters type to find people.

### 5. Tell the user

Write to the user directly, in Portuguese, in this shape:

1. **O que está crescendo:** up to three roles, each with its numbers and where they came from.
2. **Onde mirar:** one main recommendation and one alternative, each with what the user already has (from
   `base-resume.json`, with concrete facts), what is missing, and a small project that would prove it.
3. **Como te encontram:** the titles and keywords to use, with a proposed LinkedIn headline and "Sobre".
4. **Próximo passo:** one action for this week.

Say what the numbers can and cannot show. The Hacker News sample is mostly foreign startups and is not
Brazil; its percentages are shares of companies hiring there. LinkedIn totals are approximate. A change of a
few points in one run is noise, so call something a trend only when it holds across months.

## Never

- Present a percentage without saying of what sample.
- State a skill or experience the user does not have in a headline or resume proposal.
- Change the resume, the profile or the preferences without the user's approval.
