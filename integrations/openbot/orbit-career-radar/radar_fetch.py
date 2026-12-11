"""Fetches the monthly "Ask HN: Who is hiring?" threads, the market sample no stack keyword filters.

Usage:
    python radar_fetch.py [--months 12]

Each top-level comment is one company's posting. A month already saved is not fetched again, except the newest
one, which still grows. Prints one JSON line: {"months": {"2026-12": 216, ...}}, or {"error": "..."} with exit
code 2.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import urllib.request
from collections.abc import Callable

from radar_files import Posting, RadarError, RadarFolder

API = "https://hn.algolia.com/api/v1"
STORIES = f"{API}/search_by_date?tags=story,author_whoishiring&hitsPerPage=100"
TITLE = re.compile(r"who is hiring\? \((\w+) (\d{4})\)", re.I)
MONTHS = ("january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
          "november", "december")
Getter = Callable[[str], dict[str, object]]


def get_json(url: str) -> dict[str, object]:
    """One public API answer."""
    request = urllib.request.Request(url, headers={"User-Agent": "orbit-career-radar"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def threads(get: Getter, wanted: int) -> list[tuple[str, str]]:
    """The newest hiring threads as (month, story id), newest first."""
    found = []
    for hit in get(STORIES)["hits"]:
        match = TITLE.search(hit.get("title") or "")
        if match and match[1].lower() in MONTHS:
            found.append((f"{match[2]}-{MONTHS.index(match[1].lower()) + 1:02d}", str(hit["objectID"])))
    return sorted(found, reverse=True)[:wanted]


def plain(markup: str) -> str:
    """Comment HTML as one line of text.

    >>> plain("Acme &amp; Co <p>We <a href='x'>hire</a>")
    'Acme & Co We hire'
    """
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", markup)).split())


def postings_of(month: str, story: dict[str, object]) -> list[Posting]:
    """The postings of one thread: its top-level comments that still have text."""
    return [
        Posting(id=str(child["id"]), month=month, header=plain(child["text"].split("<p>")[0])[:300],
                text=plain(child["text"])[:4000])
        for child in story.get("children", []) if child.get("text")
    ]


def fetch(folder: RadarFolder, get: Getter, wanted: int) -> dict[str, int]:
    """Saves the missing months and the newest one; returns each month's number of postings."""
    found = threads(get, wanted)
    if not found:
        raise RadarError(f'Expected "Who is hiring?" threads from {STORIES}, found none')
    sizes: dict[str, int] = {}
    for index, (month, story_id) in enumerate(found):
        if index > 0 and folder.month_file(month).is_file():
            continue
        postings = postings_of(month, get(f"{API}/items/{story_id}"))
        folder.save_month(month, postings)
        sizes[month] = len(postings)
    return sizes


def main(argv: list[str] | None = None, folder: RadarFolder | None = None, get: Getter = get_json) -> int:
    """Prints the JSON line; returns the exit code."""
    parser = argparse.ArgumentParser(description="Fetch the monthly hiring threads.")
    parser.add_argument("--months", type=int, default=12)
    arguments = parser.parse_args(sys.argv[1:] if argv is None else argv)
    try:
        sizes = fetch(folder or RadarFolder.from_environment(), get, arguments.months)
    except (RadarError, OSError, ValueError, KeyError) as error:
        print(json.dumps({"error": f"Could not fetch: {type(error).__name__}: {error}"}))
        return 2
    print(json.dumps({"months": sizes}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
