"""Records how many jobs a job site's search shows for a role, so the radar can follow it over time.

Usage:
    python radar_counts.py --role "AI Engineer" --where Brasil --count 1240 [--day 2026-12-11]

`--count` is the total the site shows for the role searched in quotes, posted in the last month. Prints one
JSON line: {"recorded": {...}}, or {"error": "..."} with exit code 2.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date

from radar_files import Count, RadarError, RadarFolder


def count_of(role: str, where: str, count: int, day: date) -> Count:
    """One checked reading."""
    if not role.strip() or not where.strip() or count < 0:
        raise RadarError(f"Expected a role, a place and a count of 0 or more, received {role!r}, {where!r}, {count}")
    return Count(role=role.strip(), where=where.strip(), count=count, day=day.isoformat())


def main(argv: list[str] | None = None, folder: RadarFolder | None = None) -> int:
    """Prints the JSON line; returns the exit code."""
    parser = argparse.ArgumentParser(description="Record a job search's result count.")
    parser.add_argument("--role", required=True)
    parser.add_argument("--where", required=True)
    parser.add_argument("--count", required=True, type=int)
    parser.add_argument("--day", type=date.fromisoformat, default=date.today())
    arguments = parser.parse_args(sys.argv[1:] if argv is None else argv)
    try:
        count = count_of(arguments.role, arguments.where, arguments.count, arguments.day)
        (folder or RadarFolder.from_environment()).add_count(count)
    except (RadarError, OSError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps({"recorded": count}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
