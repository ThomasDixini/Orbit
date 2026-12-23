"""Compares the stacks the user could work in by the chance each gives them, not only by how many jobs it has.

A person who masters one stack can move to another when the rest of the job is familiar: APIs, databases, tests,
cloud. So each stack gets two scores: how much of its jobs the user covers today, and how much they cover once
the stack's own language and framework are set aside, which is what carries over.

Usage:
    python stack_fit.py --postings postings.json --owned owned-skills.json --jobs known-jobs.json \
        [--preferences ~/OpenBot/Shared/job-search/preferences.json]

`postings.json`, `owned-skills.json` and `known-jobs.json` are the saved answers of `GET /job-postings`,
`GET /owned-skills` and `GET /jobs`. The stacks come from `discovery.stacks` in the preferences, plus the
candidates below, so a stack never looked at shows up with 0 jobs instead of going unnoticed. Prints a Markdown
table in Portuguese; exit code 2 means an input could not be read.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from statistics import mean
from typing import Any

from market import Posting, merge_duplicates, skill_key, skills_of

CANDIDATES: dict[str, tuple[str, ...]] = {
    ".NET": (".net", "c#", "asp.net", "asp.net core", ".net core", "entity framework", "entity framework core"),
    "Python": ("python", "django", "fastapi", "flask"),
    "Java/Kotlin": ("java", "kotlin", "spring", "spring boot"),
    "Node.js": ("node", "node.js", "nodejs", "nestjs", "typescript", "javascript", "express"),
    "Go": ("go", "golang"),
    "Dados": ("data engineer", "engenheiro de dados", "etl", "spark", "airflow", "databricks"),
    "Cloud/DevOps": ("devops", "sre", "platform engineer", "terraform", "kubernetes"),
    "IA aplicada": ("ai engineer", "llm", "rag", "langchain", "engenheiro de ia"),
}
ANSWERED = ("inReview", "interview", "offer")
FEW_JOBS = 8


@dataclass(frozen=True)
class StackFit:
    """What the recorded jobs say about one stack for this user."""

    name: str
    jobs: int
    remote: int
    entry_or_mid: int
    today: float
    carried_over: float
    applied: int
    answered: int


def names_stack(text: str, terms: Iterable[str]) -> bool:
    """Whether a title or a skill names one of the stack's terms, as whole words.

    >>> names_stack("Desenvolvedor JavaScript", ["java"]), names_stack("Dev Backend (.NET)", [".net"])
    (False, True)
    """
    plain = skill_key(text)
    return any(re.search(rf"(?<![\w.]){re.escape(skill_key(term))}(?![\w+#])", plain) for term in terms)


def belongs(job: dict[str, Any], terms: tuple[str, ...]) -> bool:
    """Whether a job is of the stack: its title says so, or it requires one of the stack's terms."""
    required = [name for name, level in skills_of(job).values() if level == "required"]
    return any(names_stack(text, terms) for text in (job["title"], *required))


def covered(posting: Posting, owned: set[str], set_aside: tuple[str, ...] = ()) -> float | None:
    """The share of a job's required skills the user has, leaving out the ones set aside; None with none left.

    >>> job = {"requirements": [{"name": n, "level": "required"} for n in ("Python", "SQL", "Docker")]}
    >>> covered(job, {"sql", "docker"}, ("python",))
    1.0
    """
    required = [key for key, (name, level) in skills_of(posting).items()
                if level == "required" and not names_stack(name, set_aside)]
    return sum(key in owned for key in required) / len(required) if required else None


def average(shares: Iterable[float | None]) -> float:
    """The mean of the shares that exist, 0 with none."""
    known = [share for share in shares if share is not None]
    return mean(known) if known else 0.0


def fit_of(name: str, terms: tuple[str, ...], postings: list[Posting], jobs: list[Posting], owned: set[str]) -> StackFit:
    """One stack's row: its jobs, how much the user covers, and what the applications to it brought."""
    mine = [posting for posting in postings if belongs(posting, terms)]
    sent = [job for job in jobs if job["status"] != "saved" and belongs(job, terms)]
    return StackFit(
        name=name, jobs=len(mine), remote=sum(posting["workMode"] == "remote" for posting in mine),
        entry_or_mid=sum(posting.get("seniority") in ("junior", "mid", "unspecified") for posting in mine),
        today=average(covered(posting, owned) for posting in mine),
        carried_over=average(covered(posting, owned, terms) for posting in mine),
        applied=len(sent), answered=sum(job["status"] in ANSWERED for job in sent),
    )


def stacks_in(preferences: dict[str, Any]) -> dict[str, tuple[str, ...]]:
    """The candidates, and the stacks the agent added on its own with their terms.

    >>> stacks_in({"discovery": {"stacks": [{"name": "Rust", "terms": ["Rust"]}]}})["Rust"]
    ('Rust',)
    """
    added = {
        str(stack["name"]): tuple(stack["terms"])
        for stack in preferences.get("discovery", {}).get("stacks", []) if stack.get("terms")
    }
    return {**CANDIDATES, **added}


def build_table(fits: list[StackFit]) -> str:
    """The comparison as Markdown, the stack with the best carry-over among the sampled ones first."""
    ranked = sorted(fits, key=lambda fit: (fit.jobs >= FEW_JOBS, fit.carried_over, fit.jobs), reverse=True)
    lines = [
        "## Onde você tem mais chance", "",
        "| Stack | Vagas | Remotas | Júnior a pleno | Cobre hoje | Cobre fora a linguagem | Candidaturas | Respostas |",
        "|---|---|---|---|---|---|---|---|",
    ]
    lines += [
        f"| {fit.name.replace('|', '/')} | {fit.jobs} | {fit.remote} | {fit.entry_or_mid} | {fit.today:.0%} | "
        f"{fit.carried_over:.0%} | {fit.applied} | {fit.answered} |" for fit in ranked
    ]
    unseen = [fit.name for fit in ranked if fit.jobs < FEW_JOBS]
    if unseen:
        lines += ["", f"Menos de {FEW_JOBS} vagas lidas, ainda sem conclusão: {', '.join(unseen)}."]
    return "\n".join(lines) + "\n"


def read_json(path: str) -> Any:
    return json.loads(Path(path).expanduser().read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    """Prints the comparison; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Compare stacks by the chance they give the user.")
    for option in ("--postings", "--owned", "--jobs"):
        parser.add_argument(option, required=True)
    parser.add_argument("--preferences")
    arguments = parser.parse_args(argv)
    try:
        postings, jobs = merge_duplicates(read_json(arguments.postings)), read_json(arguments.jobs)
        owned = {skill["key"] for skill in read_json(arguments.owned)}
        stacks = stacks_in(read_json(arguments.preferences) if arguments.preferences else {})
        table = build_table([fit_of(name, terms, postings, jobs, owned) for name, terms in stacks.items()])
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"Could not read the inputs: {error!r}", file=sys.stderr)
        return 2
    sys.stdout.write(table)
    return 0


if __name__ == "__main__":
    sys.exit(main())
