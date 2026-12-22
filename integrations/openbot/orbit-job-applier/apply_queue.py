"""Says which saved jobs to apply to now, which still need a resume and which to stop retrying.

Without this a run opens the same blocked or closed jobs every day. A job is parked when its posting
closed, when only the user can finish it, when it failed on two different days, or when it asks the user to be
somewhere far from the places `funnel.nearPlaces` of the preferences names.

Usage:
    python apply_queue.py list --jobs known-jobs.json --failures apply-failures.jsonl --resumes out/ \
        --preferences preferences.json
    python apply_queue.py fail li-1 --failures apply-failures.jsonl --channel linkedIn \
        --kind closed --cause "posting closed" --tried "opened the page"

The PDFs are inside the resume folder (`~/OpenBot/Shared/resume`, or ORBIT_RESUME_DIR) and every other file inside
the job-search folder (`~/OpenBot/Shared/job-search`, or ORBIT_JOBSEARCH_DIR). A path outside them is refused: it
prints {"error": ...} and exits with 2.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import pathlib
import re
import sys
import unicodedata
from typing import Any

SHARED_FOLDER = pathlib.Path.home() / "OpenBot" / "Shared"
MAX_FAILED_DAYS = 2
KINDS = ("closed", "user", "error")
CLOSED_WORDS = ("encerrad", "fechad", "nao aceita candidaturas", "closed", "expirad")
USER_WORDS = (
    "criar conta",
    "cria conta",
    "captcha",
    "turnstile",
    "data de nascimento",
    "avaliacao",
    "assessment",
)
ATTEMPT_LINE = re.compile(r"^(tentativa|verificado)")
DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
PLACE_LINE = re.compile(r"^(location|local)\s*:")
MATCH_PERCENT = re.compile(r"\((\d{1,3})%\)")


class QueueError(Exception):
    """Something the script refuses, with the value that broke the rule."""


def path_inside(folder: pathlib.Path, argument: str) -> pathlib.Path:
    """The file an argument names, which must be inside the folder.

    >>> path_inside(pathlib.Path("job-search"), "../secrets.json")  # doctest: +ELLIPSIS
    Traceback (most recent call last):
    apply_queue.QueueError: Expected a path inside ...
    """
    root = folder.expanduser().resolve()
    path = (root / pathlib.Path(argument).expanduser()).resolve()
    if not path.is_relative_to(root):
        raise QueueError(f'Expected a path inside "{root}", received "{argument}"')
    return path


def plain(text: str) -> str:
    """Lower case without accents, so notes written either way match.

    >>> plain("Não aceita")
    'nao aceita'
    """
    decomposed = unicodedata.normalize("NFKD", text.lower())
    return "".join(mark for mark in decomposed if not unicodedata.combining(mark))


def attempts_of(job: dict[str, Any], failures: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Every failed attempt of a job, from its notes and from the failures file."""
    lines = [plain(line.strip()) for line in (job.get("notes") or "").splitlines()]
    noted = [
        {"on": (DAY.findall(line) or [""])[0], "cause": line, "kind": ""}
        for line in lines
        if ATTEMPT_LINE.match(line)
    ]
    filed = [
        {"on": entry.get("on", ""), "cause": plain(entry.get("cause", "")), "kind": entry.get("kind", "")}
        for entry in failures
        if entry.get("job") == job["id"]
    ]
    return noted + filed


def parked_reason(attempts: list[dict[str, str]]) -> str:
    """Why a job should not be tried again, or an empty string."""
    for attempt in attempts:
        if attempt["kind"] == "closed" or any(word in attempt["cause"] for word in CLOSED_WORDS):
            return "closed"
        if attempt["kind"] == "user" or any(word in attempt["cause"] for word in USER_WORDS):
            return "needs the user"
    failed_days = {attempt["on"] for attempt in attempts if attempt["on"]}
    return f"failed on {len(failed_days)} days" if len(failed_days) >= MAX_FAILED_DAYS else ""


def far_reason(job: dict[str, Any], near_places: list[str]) -> str:
    """Why the user cannot take a job that is not remote, or an empty string.

    >>> job = {"workMode": "hybrid", "notes": "Local: Barueri, SP · Híbrido"}
    >>> far_reason(job, ["Campinas"]), far_reason({**job, "workMode": "remote"}, ["Campinas"])
    ('hybrid, far from the user', '')
    """
    if not near_places or job.get("workMode") not in ("hybrid", "onSite"):
        return ""
    lines = [plain(line.strip()) for line in (job.get("notes") or "").splitlines()]
    place = next((line for line in lines if PLACE_LINE.match(line)), "")
    if any(plain(near) in place for near in near_places):
        return ""
    return f"{job['workMode']}, far from the user" if place else f"{job['workMode']}, its place is not in the notes"


def has_resume(job_id: str, resumes: pathlib.Path) -> bool:
    """Whether the job has a PDF written for its posting, and not older than its tailoring file.

    A tailoring file without a `posting` is from when resumes were copies of the base one: it counts as none.
    """
    tailoring = resumes.parent / "tailored" / f"{job_id}.json"
    if not tailoring.exists() or not json.loads(tailoring.read_text(encoding="utf-8")).get("posting"):
        return False
    written = tailoring.stat().st_mtime
    return any(pdf.stat().st_mtime >= written for pdf in resumes.glob(f"*- {job_id}.pdf"))


def summary(job: dict[str, Any], attempts: list[dict[str, str]]) -> dict[str, Any]:
    """What a run needs to know about one job."""
    found = MATCH_PERCENT.search(job.get("notes") or "")
    return {
        "id": job["id"],
        "company": job.get("company", ""),
        "title": job.get("title", ""),
        "source": job.get("source", ""),
        "url": job.get("url", ""),
        "match": int(found.group(1)) if found else 0,
        "failedBefore": len({attempt["on"] for attempt in attempts}),
    }


def build_queue(
    jobs: list[dict[str, Any]],
    failures: list[dict[str, Any]],
    resumes: pathlib.Path,
    today: datetime.date,
    near_places: list[str] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Splits the saved jobs; ready ones go new companies first, then the ones that never failed, then by match."""
    applied_to = {plain(job.get("company", "")) for job in jobs if job.get("status") != "saved"}
    queue: dict[str, list[dict[str, Any]]] = {"ready": [], "needsResume": [], "parked": []}
    for job in (job for job in jobs if job.get("status") == "saved"):
        attempts = attempts_of(job, failures)
        entry = summary(job, attempts)
        reason = parked_reason(attempts) or far_reason(job, near_places or [])
        if not reason and any(attempt["on"] == today.isoformat() for attempt in attempts):
            reason = "already tried today"
        if reason:
            queue["parked"].append({**entry, "reason": reason})
        else:
            queue["ready" if has_resume(job["id"], resumes) else "needsResume"].append(entry)
    for name in ("ready", "needsResume"):
        queue[name].sort(
            key=lambda entry: (plain(entry["company"]) in applied_to, entry["failedBefore"], -entry["match"])
        )
    return queue


def read_failures(path: pathlib.Path) -> list[dict[str, Any]]:
    """The recorded failures; no file means none."""
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def read_jobs(path: pathlib.Path) -> list[dict[str, Any]]:
    """The answer of `GET /jobs`, saved to a file."""
    content = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(content, list):
        raise ValueError(f"{path} holds a {type(content).__name__}; expected the list GET /jobs answers")
    return content


def read_near_places(path: pathlib.Path) -> list[str]:
    """The places the user can go to for a hybrid job; none named means no limit."""
    return list(json.loads(path.read_text(encoding="utf-8")).get("funnel", {}).get("nearPlaces", []))


def record_failure(path: pathlib.Path, entry: dict[str, str]) -> None:
    """Appends one failed attempt to the failures file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False) + "\n")


def parse(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="The application queue.")
    commands = parser.add_subparsers(dest="command", required=True)
    listing = commands.add_parser("list")
    listing.add_argument("--jobs", required=True)
    listing.add_argument("--resumes", required=True)
    listing.add_argument("--preferences")
    failing = commands.add_parser("fail")
    failing.add_argument("job")
    failing.add_argument("--channel", required=True)
    failing.add_argument("--kind", choices=KINDS, required=True)
    failing.add_argument("--cause", required=True)
    failing.add_argument("--tried", required=True)
    for command in (listing, failing):
        command.add_argument("--failures", required=True)
        command.add_argument("--today", type=datetime.date.fromisoformat, default=datetime.date.today())
    return parser.parse_args(argv)


def list_queue(arguments: argparse.Namespace, job_search: pathlib.Path, resume: pathlib.Path) -> None:
    """Prints the saved jobs, split by what to do with each."""
    jobs = read_jobs(path_inside(job_search, arguments.jobs))
    failures = read_failures(path_inside(job_search, arguments.failures))
    preferences = arguments.preferences
    near_places = read_near_places(path_inside(job_search, preferences)) if preferences else []
    queue = build_queue(jobs, failures, path_inside(resume, arguments.resumes), arguments.today, near_places)
    # ASCII so a Windows console cannot fail on an accented company name.
    print(json.dumps(queue, indent=1))


def fail(arguments: argparse.Namespace, job_search: pathlib.Path) -> None:
    """Records one failed attempt."""
    entry = {"job": arguments.job, "channel": arguments.channel, "on": arguments.today.isoformat()}
    entry |= {"kind": arguments.kind, "cause": arguments.cause, "fixTried": arguments.tried}
    record_failure(path_inside(job_search, arguments.failures), entry)


def main(argv: list[str], job_search: pathlib.Path, resume: pathlib.Path) -> int:
    """Runs one command; exits with 2 when a path is refused."""
    arguments = parse(argv)
    try:
        if arguments.command == "fail":
            fail(arguments, job_search)
        else:
            list_queue(arguments, job_search, resume)
    except QueueError as error:
        print(json.dumps({"error": str(error)}))
        return 2
    return 0


def folder_from(variable: str, name: str) -> pathlib.Path:
    """A folder of the agents: the one the environment names, or the default."""
    return pathlib.Path(os.environ.get(variable) or SHARED_FOLDER / name)


if __name__ == "__main__":
    folders = folder_from("ORBIT_JOBSEARCH_DIR", "job-search"), folder_from("ORBIT_RESUME_DIR", "resume")
    sys.exit(main(sys.argv[1:], *folders))
