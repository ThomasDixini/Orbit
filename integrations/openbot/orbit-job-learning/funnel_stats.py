"""Reads the applications in Orbit and says which channels, sources and work modes get answers.

Usage:
    python funnel_stats.py --jobs jobs.json [--today 2026-12-18] [--min-sample 5] [--min-gap 15]

`jobs.json` is the saved answer of GET /jobs, inside the job-search folder (`~/OpenBot/Shared/job-search`
unless ORBIT_JOBSEARCH_DIR names another); a path outside it is refused. A job counts as applied from its first
`applied` move, and as answered when a later move reaches `inReview`, `interview`, `offer` or `rejected`.

Prints one JSON line: the totals, one block per channel, source and work mode, and `signals`: the groups
whose answer rate is at least `--min-gap` points away from the total, with `--min-sample` applications or more.
A group with a smaller sample is never a signal, only a number. On a problem it prints {"error": ...}, exit 2.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any

FOLDER_VARIABLE = "ORBIT_JOBSEARCH_DIR"
DEFAULT_FOLDER = Path.home() / "OpenBot" / "Shared" / "job-search"
ANSWERED = ("inReview", "interview", "offer", "rejected")
INTERVIEWED = ("interview", "offer")
WAITING_AFTER_DAYS = 14
SENT_LINE = re.compile(r"Candidatura enviada (?:via|por) (.+?)(?: para| em \d{4}-\d{2}-\d{2}| \()", re.IGNORECASE)
CHANNELS = (("easy apply", "linkedIn"), ("indeed", "indeed"), ("glassdoor", "glassdoor"), ("gupy", "gupy"),
            ("e-mail", "email"), ("email", "email"))


class StatsError(Exception):
    """Something the script refuses, with the value that broke the rule."""


def read_jobs(folder: Path, argument: str) -> list[dict[str, Any]]:
    """The jobs of a saved GET /jobs answer, which must be inside the job-search folder.

    >>> read_jobs(Path("job-search"), "../secrets.json")  # doctest: +ELLIPSIS
    Traceback (most recent call last):
    funnel_stats.StatsError: Expected a path inside ...
    """
    root = folder.expanduser().resolve()
    path = (root / argument).resolve()
    if not path.is_relative_to(root):
        raise StatsError(f'Expected a path inside "{root}", received "{argument}"')
    try:
        jobs = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise StatsError(f'Cannot read the jobs in "{path}": {error}') from error
    if not isinstance(jobs, list):
        raise StatsError(f'Expected a list of jobs in "{path}"')
    return jobs


def channel_of(job: dict[str, Any]) -> str:
    """Where the application went, from the note the applier wrote; the job's source when there is none.

    >>> channel_of({"notes": "Candidatura enviada via Easy Apply em 2026-12-09 com a.pdf.", "source": "other"})
    'linkedIn'
    >>> channel_of({"notes": "", "source": "indeed"})
    'indeed'
    """
    found = SENT_LINE.search(job.get("notes") or "")
    text = found.group(1).lower() if found else ""
    for marker, channel in CHANNELS:
        if marker in text:
            return channel
    return "companySite" if found else str(job.get("source") or "other")


def first_change(job: dict[str, Any], statuses: tuple[str, ...], after: date | None = None) -> date | None:
    """The day of the first move into one of the statuses, not before `after`."""
    days = sorted(date.fromisoformat(change["on"]) for change in job.get("statusChanges", [])
                  if change["status"] in statuses)
    return next((day for day in days if after is None or day >= after), None)


def application_of(job: dict[str, Any]) -> dict[str, Any] | None:
    """What happened to one application, or None for a job never applied to."""
    applied = first_change(job, ("applied",))
    if applied is None:
        return None
    answered = first_change(job, ANSWERED, applied)
    return {
        "channel": channel_of(job),
        "source": str(job.get("source") or "other"),
        "workMode": str(job.get("workMode") or "unknown"),
        "appliedOn": applied,
        "answeredAfterDays": (answered - applied).days if answered else None,
        "interview": first_change(job, INTERVIEWED, applied) is not None,
    }


def summarize(applications: list[dict[str, Any]], today: date) -> dict[str, Any]:
    """The counts of a group of applications.

    >>> summarize([{"answeredAfterDays": 3, "interview": True, "appliedOn": date(2026, 12, 1)}], date(2026, 12, 18))["answerRate"]
    100.0
    """
    answered = [a["answeredAfterDays"] for a in applications if a["answeredAfterDays"] is not None]
    total = len(applications)
    waiting = sum(1 for a in applications if a["answeredAfterDays"] is None
                  and (today - a["appliedOn"]).days > WAITING_AFTER_DAYS)
    return {
        "applied": total,
        "answered": len(answered),
        "interviews": sum(1 for a in applications if a["interview"]),
        "answerRate": round(100 * len(answered) / total, 1) if total else 0.0,
        "medianDaysToAnswer": statistics.median(answered) if answered else None,
        "waitingTooLong": waiting,
    }


def grouped(applications: list[dict[str, Any]], key: str, today: date) -> dict[str, dict[str, Any]]:
    """One summary per value of a dimension (channel, source or workMode)."""
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for application in applications:
        groups[application[key]].append(application)
    return {name: summarize(items, today) for name, items in sorted(groups.items())}


def signals_of(total: dict[str, Any], dimensions: dict[str, dict[str, dict[str, Any]]],
               min_sample: int, min_gap: float) -> list[dict[str, Any]]:
    """The groups with a sample big enough whose answer rate sits far from the total's."""
    found = []
    for dimension, groups in dimensions.items():
        for name, stats in groups.items():
            gap = round(stats["answerRate"] - total["answerRate"], 1)
            if stats["applied"] >= min_sample and abs(gap) >= min_gap:
                found.append({"dimension": dimension, "name": name, "gapPoints": gap, "applied": stats["applied"]})
    return sorted(found, key=lambda signal: -abs(signal["gapPoints"]))


def build_stats(jobs: list[dict[str, Any]], today: date, min_sample: int, min_gap: float) -> dict[str, Any]:
    """The whole answer: totals, the three dimensions and the signals."""
    applications = [a for a in map(application_of, jobs) if a is not None]
    total = summarize(applications, today)
    dimensions = {key: grouped(applications, key, today) for key in ("channel", "source", "workMode")}
    return {"today": today.isoformat(), "total": total, **{f"by{key[0].upper()}{key[1:]}": value
            for key, value in dimensions.items()}, "signals": signals_of(total, dimensions, min_sample, min_gap)}


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    """The command line: the jobs file and the thresholds."""
    parser = argparse.ArgumentParser(description="Which channels, sources and work modes get answers.")
    parser.add_argument("--jobs", required=True)
    parser.add_argument("--today", type=date.fromisoformat, default=None)
    parser.add_argument("--min-sample", type=int, default=5)
    parser.add_argument("--min-gap", type=float, default=15.0)
    return parser.parse_args(argv)


def main(argv: list[str], folder: Path) -> int:
    """Runs the command line and prints its one JSON line."""
    arguments = parse_arguments(argv)
    try:
        jobs = read_jobs(folder, arguments.jobs)
    except StatsError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    stats = build_stats(jobs, arguments.today or date.today(), arguments.min_sample, arguments.min_gap)
    print(json.dumps(stats, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:], Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER)))
