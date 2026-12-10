"""Fetches the jobs of the company boards and remote-job APIs the user listed, for the job scout.

Usage:
    python fetch_boards.py --preferences ~/OpenBot/Shared/job-search/preferences.json \
        --known known-postings.json --known known-jobs.json > candidates.json

Asks each public API in the preferences once, drops the postings that miss the filters or that Orbit
already holds, and prints one UTF-8 JSON document: {"candidates": [...], "skipped": {...}, "errors": [...]}.
A board that fails is listed in "errors" and the others still run. Exit code 2 means the preferences or a
known file could not be read; the JSON then holds only "error".
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable

from boards import Candidate, fold, read_ashby, read_greenhouse, read_lever, read_remotive

USER_AGENT = "Orbit-job-scout/1.0"
TIMEOUT_SECONDS = 20
BOARD_KINDS = ("greenhouse", "lever", "ashby")
URLS = {
    "greenhouse": "https://boards-api.greenhouse.io/v1/boards/{}/jobs?content=true",
    "lever": "https://api.lever.co/v0/postings/{}?mode=json",
    "ashby": "https://api.ashbyhq.com/posting-api/job-board/{}?includeCompensation=true",
    "remotive": "https://remotive.com/api/remote-jobs?search={}",
}
READERS = {"greenhouse": read_greenhouse, "lever": read_lever, "ashby": read_ashby, "remotive": read_remotive}
SKIP_REASONS = ("known", "title", "excluded", "old")


class Fetcher:
    """Reads JSON over HTTPS. Tests replace it with a fake that answers from memory."""

    def get_json(self, url: str) -> Any:
        """The JSON a public API answers for a GET.

        >>> Fetcher().get_json("https://api.lever.co/v0/postings/leverdemo?mode=json")  # doctest: +SKIP
        [{'id': '...', 'text': 'Customer Success Manager', ...}]
        """
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return json.load(response)


@dataclass(frozen=True)
class Board:
    """One place to ask: a company board (Greenhouse, Lever, Ashby) or a Remotive search."""

    kind: str
    slug: str
    company: str | None = None

    @property
    def label(self) -> str:
        """How the report names the board.

        >>> Board("lever", "acme").label
        'lever:acme'
        """
        return f"{self.kind}:{self.slug}"

    def url(self) -> str:
        """The public API address of the board, with the slug escaped.

        >>> Board("remotive", "c#").url()
        'https://remotive.com/api/remote-jobs?search=c%23'
        """
        return URLS[self.kind].format(urllib.parse.quote(self.slug, safe=""))


@dataclass(frozen=True)
class Preferences:
    """The part of preferences.json this script reads; the agent reads the rest."""

    keywords: tuple[str, ...]
    exclude_words: tuple[str, ...]
    exclude_companies: frozenset[str]
    max_age_days: int
    max_candidates: int
    boards: tuple[Board, ...]


def load_preferences(path: Path) -> Preferences:
    """Reads the filters and the boards from the user's preferences file.

    >>> load_preferences(Path("preferences.json")).max_age_days  # doctest: +SKIP
    7
    """
    data = json.loads(path.read_text(encoding="utf-8"))
    return Preferences(
        keywords=tuple(fold(term).strip() for term in data.get("keywords", []) if term.strip()),
        exclude_words=tuple(fold(term).strip() for term in data.get("excludeWords", []) if term.strip()),
        exclude_companies=frozenset(fold(name).strip() for name in data.get("excludeCompanies", [])),
        max_age_days=int(data.get("maxAgeDays", 7)),
        max_candidates=int(data.get("maxBoardCandidates", 60)),
        boards=boards_of(data),
    )


def boards_of(data: dict[str, Any]) -> tuple[Board, ...]:
    """The boards to ask: each listed company board, then each Remotive search.

    >>> boards_of({"boards": {"lever": [{"slug": "acme", "company": "Acme"}]}, "remotiveSearches": [".net"]})
    (Board(kind='lever', slug='acme', company='Acme'), Board(kind='remotive', slug='.net', company=None))
    """
    listed = data.get("boards") or {}
    boards = [_board(kind, entry) for kind in BOARD_KINDS for entry in listed.get(kind, [])]
    boards += [Board("remotive", search) for search in data.get("remotiveSearches", [])]
    return tuple(boards)


def _board(kind: str, entry: str | dict[str, str]) -> Board:
    if isinstance(entry, str):
        return Board(kind, entry)
    return Board(kind, entry["slug"], entry.get("company"))


def load_known_ids(paths: Iterable[str]) -> set[str]:
    """The ids Orbit already holds, from saved answers of GET /job-postings or GET /jobs.

    >>> load_known_ids([])
    set()
    """
    known: set[str] = set()
    for path in paths:
        items = json.loads(Path(path).expanduser().read_text(encoding="utf-8"))
        known.update(item["id"] if isinstance(item, dict) else str(item) for item in items)
    return known


@lru_cache(maxsize=256)
def _term_pattern(term: str) -> re.Pattern[str]:
    """A term as a whole word: "go" does not match "google", but ".net" matches "asp.net"."""
    left = r"(?<![a-z0-9])" if term[:1].isalnum() else ""
    right = r"(?![a-z0-9])" if term[-1:].isalnum() else ""
    return re.compile(left + re.escape(term) + right)


def mentions(text: str, terms: Iterable[str]) -> bool:
    """Whether the text holds any of the terms, ignoring case and accents.

    >>> mentions("Desenvolvedor Back-end ASP.NET", [".net"]), mentions("Google Ads", ["go"])
    (True, False)
    """
    folded = fold(text)
    return any(_term_pattern(term).search(folded) for term in terms)


def skip_reason(candidate: Candidate, preferences: Preferences, known: set[str], oldest_day: str) -> str | None:
    """Why the scout should not map this posting, or None when it should.

    >>> prefs = Preferences(("c#",), (), frozenset(), 7, 60, ())
    >>> skip_reason(Candidate("gh-1", "companySite", "b", "Java Dev", "A", "", "", None, None, None, None,
    ...     None, ""), prefs, set(), "2026-12-01")
    'title'
    """
    if candidate.id in known:
        return "known"
    if preferences.keywords and not mentions(candidate.title, preferences.keywords):
        return "title"
    if mentions(candidate.title, preferences.exclude_words):
        return "excluded"
    if fold(candidate.company).strip() in preferences.exclude_companies:
        return "excluded"
    if candidate.posted_on is not None and candidate.posted_on < oldest_day:
        return "old"
    return None


def collect(boards: Iterable[Board], fetcher: Fetcher) -> tuple[list[Candidate], list[dict[str, str]]]:
    """Asks every board once; a board that fails goes to the errors and the rest still run."""
    found: list[Candidate] = []
    errors: list[dict[str, str]] = []
    for board in boards:
        try:
            found.extend(READERS[board.kind](board.slug, board.company, fetcher.get_json(board.url())))
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
            errors.append({"board": board.label, "error": describe(error)})
    return found, errors


def describe(error: Exception) -> str:
    """A short reason for a failed board, for the report.

    >>> describe(ValueError("Expected a list of jobs in the answer"))
    'Expected a list of jobs in the answer'
    """
    if isinstance(error, urllib.error.HTTPError):
        return f"HTTP {error.code}"
    return (str(error) or type(error).__name__)[:200]


def sift(
    found: Iterable[Candidate], preferences: Preferences, known: set[str], oldest_day: str
) -> tuple[list[Candidate], dict[str, int]]:
    """Keeps the postings worth mapping, once each, and counts why the others were dropped."""
    kept: list[Candidate] = []
    seen = set(known)
    skipped = dict.fromkeys(SKIP_REASONS, 0)
    for candidate in found:
        reason = skip_reason(candidate, preferences, seen, oldest_day)
        if reason is None:
            kept.append(candidate)
            seen.add(candidate.id)
        else:
            skipped[reason] += 1
    return kept, skipped


def scout_boards(preferences: Preferences, known: set[str], fetcher: Fetcher, today: date) -> dict[str, Any]:
    """The report the script prints: the newest postings first, up to the limit of the preferences."""
    found, errors = collect(preferences.boards, fetcher)
    oldest_day = (today - timedelta(days=max(preferences.max_age_days, 1) - 1)).isoformat()
    kept, skipped = sift(found, preferences, known, oldest_day)
    newest_first = sorted(kept, key=lambda candidate: candidate.posted_on or "", reverse=True)
    skipped["overLimit"] = max(0, len(newest_first) - preferences.max_candidates)
    candidates = [candidate.to_json() for candidate in newest_first[: preferences.max_candidates]]
    return {"candidates": candidates, "skipped": skipped, "errors": errors}


def parse_arguments(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Fetch the jobs of public job boards for the job scout.")
    parser.add_argument("--preferences", required=True, help="Path of the user's preferences.json")
    parser.add_argument("--known", action="append", default=[], help="Saved GET /job-postings or /jobs answer")
    parser.add_argument("--today", help="The day the run counts from, as yyyy-MM-dd (default: today)")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None, fetcher: Fetcher | None = None) -> int:
    """Runs the script and prints its JSON report; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(argv)
    try:
        preferences = load_preferences(Path(arguments.preferences).expanduser())
        known = load_known_ids(arguments.known)
        today = date.fromisoformat(arguments.today) if arguments.today else date.today()
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print(json.dumps({"error": f"Could not read the input: {describe(error)}"}))
        return 2
    report = scout_boards(preferences, known, fetcher or Fetcher(), today)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
