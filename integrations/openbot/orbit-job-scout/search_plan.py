"""Says which searches a scout run has to do, as ready-to-open links, and whether it has done enough.

The script decides so a run cannot skip the boolean searches or the posts: the agent opens each link,
logs what it found, and may only end when `status` says the run is complete.

Usage:
    python search_plan.py plan --preferences preferences.json --log search-log.jsonl
    python search_plan.py log --log search-log.jsonl --key "linkedin-posts|dotnet|Brasil" --new 3 --funnel 1
    python search_plan.py status --preferences preferences.json --log search-log.jsonl
"""

from __future__ import annotations

import argparse
import datetime
import json
import pathlib
import sys
import urllib.parse
from typing import Any, NamedTuple

DEFAULT_TARGET = 40
MANDATORY_SEARCHES = 20
DEFAULT_MAX_AGE_DAYS = 7
SECONDS_PER_DAY = 86400

STACK_TERMS: dict[str, tuple[str, ...]] = {
    "dotnet": (".NET", "C#", "ASP.NET"),
    "java": ("Java", "Kotlin", "Spring"),
    "node": ("Node.js", "TypeScript", "NestJS"),
    "python": ("Python", "Go", "Golang"),
    "backend": ("Backend", "Back-end", "Software Engineer"),
}
ROLE_TERMS = ("desenvolvedor", "developer", "engenheiro", "engineer", "programador")
HIRING_TERMS = ("vaga", "vagas", "contratando", "hiring", "oportunidade")
EXCLUDED_TERMS = ("estágio", "intern", "frontend")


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


def jobs_query(stack: str) -> str:
    """The boolean query of the LinkedIn jobs search for one stack."""
    excluded = any_of(EXCLUDED_TERMS)
    return f"{any_of(STACK_TERMS[stack])} AND {any_of(ROLE_TERMS)} NOT {excluded}"


def posts_query(stack: str) -> str:
    """The boolean query that finds people posting that they are hiring for one stack."""
    return f"{any_of(HIRING_TERMS)} AND {any_of(STACK_TERMS[stack])}"


def link(base: str, **parameters: str) -> str:
    """A search address with its parameters encoded."""
    return f"{base}?{urllib.parse.urlencode(parameters)}"


def linkedin_searches(stack: str, max_age_days: int) -> list[Search]:
    """The boolean jobs search (Brazil and remote) and the newest-posts search of one stack."""
    window = f"r{max_age_days * SECONDS_PER_DAY}"
    jobs = "https://www.linkedin.com/jobs/search/"
    posts = "https://www.linkedin.com/search/results/content/"
    query = jobs_query(stack)
    return [
        Search(f"linkedin-jobs|{stack}|Brasil", link(jobs, keywords=query, location="Brasil", f_TPR=window)),
        Search(f"linkedin-jobs|{stack}|Remote", link(jobs, keywords=query, f_WT="2", f_TPR=window)),
        Search(f"linkedin-posts|{stack}|Brasil", link(posts, keywords=posts_query(stack), sortBy='"date_posted"')),
    ]


def other_searches(stack: str, max_age_days: int, today: datetime.date) -> list[Search]:
    """Gupy, Indeed and Google (company career pages) for one stack."""
    term = STACK_TERMS[stack][0]
    since = today - datetime.timedelta(days=max_age_days)
    google = f'(site:gupy.io OR site:jobs.lever.co OR site:job-boards.greenhouse.io) "{term}" after:{since}'
    indeed = link("https://br.indeed.com/jobs", q=term, fromage=str(max_age_days))
    return [
        Search(f"gupy|{stack}|Brasil", f"https://portal.gupy.io/job-search/term={urllib.parse.quote(term)}"),
        Search(f"indeed|{stack}|Brasil", indeed),
        Search(f"google|{stack}|Brasil", link("https://www.google.com/search", q=google)),
    ]


def all_searches(preferences: dict[str, Any], today: datetime.date) -> list[Search]:
    """Every search of a run: all LinkedIn ones first, stack by stack, then the other sites."""
    max_age_days = int(preferences.get("maxAgeDays", DEFAULT_MAX_AGE_DAYS))
    linkedin = [search for stack in STACK_TERMS for search in linkedin_searches(stack, max_age_days)]
    others = [search for stack in STACK_TERMS for search in other_searches(stack, max_age_days, today)]
    return linkedin + others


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


def parse(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Plan and check a job scout run.")
    parser.add_argument("command", choices=["plan", "log", "status"])
    parser.add_argument("--preferences", type=pathlib.Path)
    parser.add_argument("--log", type=pathlib.Path, required=True)
    parser.add_argument("--key")
    parser.add_argument("--new", type=int, default=0)
    parser.add_argument("--funnel", type=int, default=0)
    parser.add_argument("--today", type=datetime.date.fromisoformat, default=datetime.date.today())
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Runs one command; `status` exits with 1 while the run is incomplete."""
    arguments = parse(argv)
    if arguments.command == "log":
        record(arguments.log, arguments.key, arguments.new, arguments.funnel, arguments.today)
        return 0
    preferences = json.loads(arguments.preferences.read_text(encoding="utf-8"))
    log = read_log(arguments.log)
    if arguments.command == "status":
        line, complete = progress(preferences, log, arguments.today)
        print(line)
        return 0 if complete else 1
    for search in pending(all_searches(preferences, arguments.today), log, arguments.today):
        print(f"{search.key}\t{search.url}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
