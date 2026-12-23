# Where the scout looks

Each job gets an Orbit id built from the site's own id, so finding it again updates the same record. An id
holds only letters, digits and dashes, at most 64 characters.

| Where | Job address | Orbit id | `source` |
|---|---|---|---|
| LinkedIn | `linkedin.com/jobs/view/<number>` | `li-<number>` | `linkedIn` |
| Indeed | `indeed.com/viewjob?jk=<key>` (also `jk=` in search links) | `in-<key>` | `indeed` |
| Glassdoor | `glassdoor.com/job-listing/...?jl=<number>` | `gd-<number>` | `glassdoor` |
| Gupy | `<company>.gupy.io/jobs/<number>` | `gupy-<number>` | `gupy` |
| Greenhouse | `job-boards.greenhouse.io/<slug>/jobs/<number>` | `gh-<number>` | `companySite` |
| Lever | `jobs.lever.co/<slug>/<uuid>` | `lv-<uuid>` | `companySite` |
| Ashby | `jobs.ashbyhq.com/<slug>/<uuid>` | `ab-<uuid>` | `companySite` |
| Remotive | `remotive.com/remote-jobs/.../<slug>-<number>` | `rm-<number>` | `other` |
| Any other company page | the page itself | `posting_id.py` (below) | `companySite` |
| Any other job site | the page itself | `posting_id.py` (below) | `other` |

For a page with no id of its own, run `python "<this skill's folder>/posting_id.py" "<job page URL>"`. It
prints `web-<16 hex characters>`, the same for the same page whatever tracking parameters the link has.

The Greenhouse, Lever, Ashby and Remotive ids are the ones `fetch_boards.py` gives, so a job found by the
script and again on Google is one record.

## Job sites (browser)

- **LinkedIn**: the Jobs search, with the "Date posted" filter. A job's page has its number in the address. A search
  link needs the place's number (`geoId=106057199` is Brazil): with `location=Brasil` it silently repeats the last
  place searched. A Posts search takes at most 6 words.
  Read the "About the job" text in full; requirements often sit at the end.
- **Indeed**: `br.indeed.com` for Brazil, `indeed.com` or the country's site for abroad. Use "Date posted".
  The `jk` value of the job's link is its key.
- **Glassdoor**: the Jobs search, with "Date posted". The `jl` value of the job's link is its number.
- **Gupy**: search on `portal.gupy.io` with each search term. Each job opens on the company's own
  `<company>.gupy.io` site; the number after `/jobs/` is its id.

## Google (browser)

Google finds company career pages that the job sites do not list. Use one query per search term, with
`after:` set to the first day of the `maxAgeDays` window:

- `site:job-boards.greenhouse.io OR site:boards.greenhouse.io "<term>" after:<yyyy-MM-dd>`
- `site:jobs.lever.co "<term>" after:<yyyy-MM-dd>`
- `site:jobs.ashbyhq.com "<term>" after:<yyyy-MM-dd>`
- `site:gupy.io "<term>" after:<yyyy-MM-dd>`
- `site:myworkdayjobs.com OR site:jobs.smartrecruiters.com OR site:apply.workable.com "<term>"`
- `"<term>" vagas` or `"<term>" jobs`, then open Google's jobs panel, which gathers many sites.

When a result is a Greenhouse, Lever or Ashby job, its board slug is in the address. If that board is not in
the preferences, map the job, add the board to `boards` yourself and say so in the report.

## Company boards (script)

`fetch_boards.py` reads these public APIs, which need no sign-in:

- Greenhouse: `https://boards-api.greenhouse.io/v1/boards/<slug>/jobs?content=true`
- Lever: `https://api.lever.co/v0/postings/<slug>?mode=json`
- Ashby: `https://api.ashbyhq.com/posting-api/job-board/<slug>?includeCompensation=true`
- Remotive: `https://remotive.com/api/remote-jobs?search=<term>`. Ask it at most a few times a day.

Lever and Ashby do not give the company's display name, so the script uses the slug unless the board in
the preferences has a `company`. Fix the name when the job page shows a better one.
