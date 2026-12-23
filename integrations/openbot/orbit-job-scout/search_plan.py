"""Turns the stacks and sites the agent chose into ready-to-open searches, and says whether a run did enough.

What to look for is the agent's call: `discovery.stacks` and `discovery.sites` in the preferences, which it
rewrites as it learns the market. The script only makes sure no run skips the boolean searches or the posts:
the agent opens each link, logs what it found, and may only end when `status` says the run is complete.

Usage:
    python search_plan.py plan --preferences preferences.json --log search-log.jsonl
    python search_plan.py log --log search-log.jsonl --key "linkedin-posts|dotnet|Brasil" --new 3 --funnel 1
    python search_plan.py status --preferences preferences.json --log search-log.jsonl

Both files are inside the job-search folder (`~/OpenBot/Shared/job-search` unless ORBIT_JOBSEARCH_DIR names
another). A path outside it is refused: it prints the reason and exits with 2.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import pathlib
import sys
import urllib.parse
from typing import Any, NamedTuple

FOLDER_VARIABLE = "ORBIT_JOBSEARCH_DIR"
DEFAULT_FOLDER = pathlib.Path.home() / "OpenBot" / "Shared" / "job-search"
DEFAULT_TARGET = 40
MANDATORY_SEARCHES = 20
DEFAULT_MAX_AGE_DAYS = 7
SECONDS_PER_DAY = 86400

# Used only until the agent writes stacks of its own in the preferences.
STARTER_STACKS: dict[str, tuple[str, ...]] = {
    "dotnet": (".NET", "C#", "ASP.NET"),
    "python": ("Python", "Django", "FastAPI"),
    "java": ("Java", "Kotlin", "Spring"),
    "node": ("Node.js", "TypeScript", "NestJS"),
    "backend": ("Backend", "Back-end", "Software Engineer"),
}
ROLE_TERMS = ("desenvolvedor", "developer", "engenheiro", "engineer", "programador")
HIRING_TERMS = ("vaga", "contratando", "hiring")
# LinkedIn's posts search answers "no results" to a query of more than 6 words, whatever they are.
MAX_POSTS_TERMS = 6
# LinkedIn's jobs search ignores a place given by its name and repeats the last one searched: it needs the number.
# Latin America brings the foreign companies that hire remote people here.
LINKEDIN_PLACES = {"Brasil": "106057199", "LatAm": "91000011", "Portugal": "100364837"}
LINKEDIN_REMOTE_ONLY = "2"
DEFAULT_EXCLUDED = ("estágio", "intern")


class Search(NamedTuple):
    """One search to run: `key` names it in the log, `url` is what the agent opens."""

    key: str
    url: str


def any_of(terms: tuple[str, ...]) -> str:
    """A boolean OR group, quoting what a search engine would otherwise split.

    >>> any_of((".NET", "vaga"))
    '(".NET" OR vaga)'
    """
    quoted = [term if term.isalnum() else f'"{term}"' for term in terms]
    return "(" + " OR ".join(quoted) + ")"


def stacks_of(preferences: dict[str, Any]) -> dict[str, tuple[str, ...]]:
    """The search terms of each stack the agent chose, in its order; the starter ones when it chose none.

    >>> stacks_of({"discovery": {"stacks": [{"name": "Dados", "terms": ["Python", "ETL"]}]}})
    {'Dados': ('Python', 'ETL')}
    """
    chosen = {
        str(stack["name"]).replace("|", "/"): tuple(stack["terms"])
        for stack in preferences.get("discovery", {}).get("stacks", [])
        if stack.get("terms") and stack.get("kind") != "dropped"
    }
    return chosen or STARTER_STACKS


def jobs_query(terms: tuple[str, ...], excluded: tuple[str, ...]) -> str:
    """The boolean query of the LinkedIn jobs search for one stack."""
    query = f"{any_of(terms)} AND {any_of(ROLE_TERMS)}"
    return f"{query} NOT {any_of(excluded)}" if excluded else query


def posts_query(terms: tuple[str, ...]) -> str:
    """The boolean query that finds people posting that they are hiring for one stack, within LinkedIn's limit.

    >>> posts_query(("Go", "Golang", "Gin", "Fiber"))
    '(vaga OR contratando OR hiring) AND (Go OR Golang OR Gin)'
    """
    return f"{any_of(HIRING_TERMS)} AND {any_of(terms[:MAX_POSTS_TERMS - len(HIRING_TERMS)])}"


def link(base: str, **parameters: str) -> str:
    """A search address with its parameters encoded."""
    return f"{base}?{urllib.parse.urlencode(parameters)}"


def linkedin_searches(
    stack: str, terms: tuple[str, ...], excluded: tuple[str, ...], max_age_days: int
) -> list[Search]:
    """The boolean search of remote jobs in each place and the newest-posts search of one stack.

    Hybrid jobs count only near the user's home, so the agent looks for those by place, outside this plan.
    """
    window = f"r{max_age_days * SECONDS_PER_DAY}"
    jobs = "https://www.linkedin.com/jobs/search/"
    posts = "https://www.linkedin.com/search/results/content/"
    query = jobs_query(terms, excluded)
    found = [
        Search(f"linkedin-jobs|{stack}|{place}",
               link(jobs, keywords=query, geoId=number, f_WT=LINKEDIN_REMOTE_ONLY, f_TPR=window))
        for place, number in LINKEDIN_PLACES.items()
    ]
    newest = link(posts, keywords=posts_query(terms), sortBy='"date_posted"')
    return [*found, Search(f"linkedin-posts|{stack}|Brasil", newest)]


def other_searches(stack: str, term: str, max_age_days: int, today: datetime.date) -> list[Search]:
    """Gupy, Indeed and Google (company career pages) for one stack."""
    since = today - datetime.timedelta(days=max_age_days)
    google = f'(site:gupy.io OR site:jobs.lever.co OR site:job-boards.greenhouse.io) "{term}" after:{since}'
    indeed = link("https://br.indeed.com/jobs", q=term, fromage=str(max_age_days))
    return [
        Search(f"gupy|{stack}|Brasil", f"https://portal.gupy.io/job-search/term={urllib.parse.quote(term)}"),
        Search(f"indeed|{stack}|Brasil", indeed),
        Search(f"google|{stack}|Brasil", link("https://www.google.com/search", q=google)),
    ]


def discovered_searches(sites: list[dict[str, str]], stack: str, term: str) -> list[Search]:
    """The sites the agent found and kept, each with a search address holding `{term}`.

    >>> discovered_searches([{"name": "acme", "url": "https://acme.test/jobs?q={term}"}], "dados", "ETL")[0].url
    'https://acme.test/jobs?q=ETL'
    """
    return [
        Search(f"{site['name']}|{stack}|site", site["url"].replace("{term}", urllib.parse.quote(term)))
        for site in sites
        if site.get("url", "").startswith("https://") and "{term}" in site["url"]
    ]


def all_searches(preferences: dict[str, Any], today: datetime.date) -> list[Search]:
    """Every search of a run: all LinkedIn ones first, stack by stack, then the other sites."""
    max_age_days = int(preferences.get("maxAgeDays", DEFAULT_MAX_AGE_DAYS))
    excluded = tuple(preferences.get("excludeWords", DEFAULT_EXCLUDED))
    sites = preferences.get("discovery", {}).get("sites", [])
    linkedin: list[Search] = []
    others: list[Search] = []
    for stack, terms in stacks_of(preferences).items():
        linkedin += linkedin_searches(stack, terms, excluded, max_age_days)
        others += discovered_searches(sites, stack, terms[0])
        others += other_searches(stack, terms[0], max_age_days, today)
    return linkedin + others


class PlanError(Exception):
    """Something the script refuses, with the value that broke the rule."""


def path_inside(folder: pathlib.Path, argument: str) -> pathlib.Path:
    """The file an argument names, which must be inside the folder.

    >>> path_inside(pathlib.Path("job-search"), "../secrets.json")  # doctest: +ELLIPSIS
    Traceback (most recent call last):
    search_plan.PlanError: Expected a path inside ...
    """
    root = folder.expanduser().resolve()
    path = (root / pathlib.Path(argument).expanduser()).resolve()
    if not path.is_relative_to(root):
        raise PlanError(f'Expected a path inside "{root}", received "{argument}"')
    return path


def read_log(path: pathlib.Path) -> list[dict[str, Any]]:
    """The logged searches; lines written in another shape are ignored."""
    if not path.exists():
        return []
    entries = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            entries.append(json.loads(line))
    return [entry for entry in entries if "key" in entry and "day" in entry]


def pending(searches: list[Search], log: list[dict[str, Any]], today: datetime.date) -> list[Search]:
    """Searches not run today: never-run ones first, then those that filled the funnel the most."""
    done = {entry["key"] for entry in log if entry["day"] == today.isoformat()}
    seen = {entry["key"] for entry in log}
    funnel: dict[str, int] = {}
    for entry in log:
        funnel[entry["key"]] = funnel.get(entry["key"], 0) + int(entry.get("inFunnel", 0))
    waiting = [search for search in searches if search.key not in done]
    return sorted(waiting, key=lambda search: (search.key in seen, -funnel.get(search.key, 0)))


def progress(preferences: dict[str, Any], log: list[dict[str, Any]], today: datetime.date) -> tuple[str, bool]:
    """One line on how far today's run is, and whether it may end.

    A run ends once it did the mandatory searches and met the target, or ran every search there is.
    """
    todays = [entry for entry in log if entry["day"] == today.isoformat()]
    done = len({entry["key"] for entry in todays})
    found = sum(int(entry.get("newJobs", 0)) for entry in todays)
    target = int(preferences.get("discovery", {}).get("targetNewJobsPerRun", DEFAULT_TARGET))
    exhausted = not pending(all_searches(preferences, today), log, today)
    complete = exhausted or (done >= MANDATORY_SEARCHES and found >= target)
    verdict = "COMPLETE" if complete else "INCOMPLETE: keep searching"
    return f"{verdict} - {done}/{MANDATORY_SEARCHES} searches, {found}/{target} new jobs today", complete


def record(path: pathlib.Path, key: str, new_jobs: int, in_funnel: int, today: datetime.date) -> None:
    """Appends one search result to the log."""
    entry = {"day": today.isoformat(), "key": key, "newJobs": new_jobs, "inFunnel": in_funnel}
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False) + "\n")


def parse(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Plan and check a job scout run.")
    parser.add_argument("command", choices=["plan", "log", "status"])
    parser.add_argument("--preferences", default="preferences.json")
    parser.add_argument("--log", required=True)
    parser.add_argument("--key")
    parser.add_argument("--new", type=int, default=0)
    parser.add_argument("--funnel", type=int, default=0)
    parser.add_argument("--today", type=datetime.date.fromisoformat, default=datetime.date.today())
    return parser.parse_args(argv)


def run(arguments: argparse.Namespace, folder: pathlib.Path) -> int:
    """Runs one command; `status` answers 1 while the run is incomplete."""
    log_file = path_inside(folder, arguments.log)
    if arguments.command == "log":
        record(log_file, arguments.key, arguments.new, arguments.funnel, arguments.today)
        return 0
    preferences = json.loads(path_inside(folder, arguments.preferences).read_text(encoding="utf-8"))
    log = read_log(log_file)
    if arguments.command == "status":
        line, complete = progress(preferences, log, arguments.today)
        print(line)
        return 0 if complete else 1
    for search in pending(all_searches(preferences, arguments.today), log, arguments.today):
        print(f"{search.key}\t{search.url}")
    return 0


def main(argv: list[str], folder: pathlib.Path) -> int:
    """Runs the command line; exits with 2 when a path is refused."""
    try:
        return run(parse(argv), folder)
    except PlanError as error:
        print(error)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:], pathlib.Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER)))
