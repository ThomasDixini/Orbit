"""Says, for each job still waiting on a company, whether it is time to follow up, to wait, or to let it go.

Usage:
    python followup_plan.py --jobs jobs.json [--today 2026-12-10] [--follow-up-after 7] [--stale-after 30] \
        [--max-follow-ups 2]

`jobs.json` is the saved answer of GET /jobs, in the follow-up folder (`~/OpenBot/Shared/job-search/followup`
unless ORBIT_FOLLOWUP_DIR names another), next to `sent-log.jsonl`. A job is quiet since the latest of:
its last status change, the last follow-up sent for it, and the last "Acompanhamento yyyy-MM-dd" line of its
notes. Each job gets one action:
- "followUp": quiet for `--follow-up-after` days, with an e-mail address in its notes and fewer than
  `--max-follow-ups` follow-ups sent;
- "noContact": time to follow up, but its notes have no e-mail address;
- "stale": applied or in review for `--stale-after` days with no news, and nothing left to try;
- "wait": nothing to do yet, or an offer, which is the user's to answer.

Prints one JSON line: {"today": ..., "jobs": [...]}, jobs to act on first; or {"error": "..."} with exit code 2.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from datetime import date, timedelta

from followup_files import FollowupError, FollowupFolder, Job, SentEntry, SentLog, contacts_of, is_active, read_jobs

NOTE_DATE = re.compile(r"Acompanhamento (\d{4}-\d{2}-\d{2})")
ORDER = ("followUp", "noContact", "stale", "wait")
STALE_STATUSES = ("applied", "inReview")


@dataclass(frozen=True)
class Rules:
    """How long to wait before a follow-up, and before giving up."""

    follow_up_after: int = 7
    stale_after: int = 30
    max_follow_ups: int = 2


@dataclass(frozen=True)
class JobState:
    """Where one job stands: how long it has been quiet and what was tried."""

    job: Job
    since: date
    quiet_since: date
    follow_ups: int
    contacts: list[str]

    @classmethod
    def of(cls, job: Job, sent: list[SentEntry]) -> JobState:
        """The state of a job from its history, its notes and the follow-ups sent for it."""
        since = date.fromisoformat(job["statusChanges"][-1]["on"])
        follow_ups = [
            entry["day"] for entry in sent if entry.get("jobId") == job["id"] and entry.get("kind") == "followUp"
        ]
        noted = NOTE_DATE.findall(job.get("notes") or "")
        touches = [since, *map(date.fromisoformat, follow_ups), *map(date.fromisoformat, noted)]
        return cls(job, since, max(touches), len(follow_ups), contacts_of(job))


def action_of(state: JobState, today: date, rules: Rules) -> tuple[str, str]:
    """The action a job needs today, and why."""
    status = state.job["status"]
    if status == "offer":
        return "wait", "An offer is the user's to answer"
    quiet_days = (today - state.quiet_since).days
    if quiet_days < rules.follow_up_after:
        next_check = state.quiet_since + timedelta(days=rules.follow_up_after)
        return "wait", f"Quiet for {quiet_days} days; follow up from {next_check.isoformat()}"
    if state.follow_ups < rules.max_follow_ups and state.contacts:
        return "followUp", f"Quiet for {quiet_days} days"
    if status in STALE_STATUSES and (today - state.since).days >= rules.stale_after:
        return "stale", f"No news for {(today - state.since).days} days since it was {status}"
    if state.follow_ups < rules.max_follow_ups:
        return "noContact", f"Quiet for {quiet_days} days, and its notes have no e-mail address"
    return "wait", f"Followed up {state.follow_ups} times already"


def plan_of(state: JobState, today: date, rules: Rules) -> dict[str, object]:
    """One job's line of the plan."""
    action, reason = action_of(state, today, rules)
    return {
        "id": state.job["id"], "title": state.job.get("title", ""), "company": state.job.get("company", ""),
        "status": state.job["status"], "since": state.since.isoformat(),
        "quietDays": (today - state.quiet_since).days, "followUps": state.follow_ups,
        "contacts": state.contacts, "action": action, "reason": reason,
    }


def build_plan(jobs: list[Job], sent: list[SentEntry], today: date, rules: Rules) -> dict[str, object]:
    """The plan for every job still waiting on a company, the ones to act on first."""
    lines = [plan_of(JobState.of(job, sent), today, rules) for job in jobs if is_active(job)]
    lines.sort(key=lambda line: (ORDER.index(str(line["action"])), -int(str(line["quietDays"]))))
    return {"today": today.isoformat(), "jobs": lines}


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Plan the follow-ups of the user's job applications.")
    parser.add_argument("--jobs", required=True, help="The saved GET /jobs answer, inside the follow-up folder")
    parser.add_argument("--today", type=date.fromisoformat, default=date.today())
    parser.add_argument("--follow-up-after", type=int, default=Rules.follow_up_after)
    parser.add_argument("--stale-after", type=int, default=Rules.stale_after)
    parser.add_argument("--max-follow-ups", type=int, default=Rules.max_follow_ups)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None, folder: FollowupFolder | None = None) -> int:
    """Prints the plan's JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    chosen = folder or FollowupFolder.from_environment()
    rules = Rules(arguments.follow_up_after, arguments.stale_after, arguments.max_follow_ups)
    try:
        plan = build_plan(read_jobs(chosen.file(arguments.jobs)), SentLog(chosen).entries(), arguments.today, rules)
    except (FollowupError, OSError, ValueError, KeyError, IndexError) as error:
        print(json.dumps({"error": f"Could not plan: {type(error).__name__}: {error}"}, ensure_ascii=False))
        return 2
    print(json.dumps(plan, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
