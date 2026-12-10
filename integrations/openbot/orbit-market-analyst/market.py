"""Adds up the job postings Orbit recorded, the same way the web's Skills page does.

A posting is the JSON `GET /job-postings` answers. A job seen on two sites shares one `duplicateKey` and
counts once. A skill is keyed by its name without extra spaces, in lower case, like Orbit's `skillKey`.
"""

from __future__ import annotations

import statistics
from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import combinations
from typing import Any, Iterable

BRAZIL = "BR"
SENIORITIES = ("intern", "junior", "mid", "senior", "lead", "unspecified")
Posting = dict[str, Any]


@dataclass(frozen=True)
class SkillDemand:
    """How many postings ask for one skill, and whether the user has it."""

    key: str
    name: str
    required_in: int
    desired_in: int
    owned: bool

    @property
    def jobs(self) -> int:
        """Postings that list the skill, required or desired.

        >>> SkillDemand("c#", "C#", 3, 1, True).jobs
        4
        """
        return self.required_in + self.desired_in

    @property
    def weight(self) -> int:
        """Study weight: 2 per posting that requires the skill and 1 per posting that desires it.

        >>> SkillDemand("c#", "C#", 3, 1, True).weight
        7
        """
        return 2 * self.required_in + self.desired_in


@dataclass(frozen=True)
class PayBand:
    """The pay stated by the postings of one currency, period and seniority."""

    currency: str
    period: str
    seniority: str
    count: int
    median: int
    lowest: int
    highest: int


def skill_key(name: str) -> str:
    """The key Orbit compares skills by.

    >>> skill_key("  ASP.NET   Core ")
    'asp.net core'
    """
    return " ".join(name.split()).lower()


def in_period(postings: Iterable[Posting], first_day: str, last_day: str) -> list[Posting]:
    """The postings first seen between two days, both included.

    >>> [p["id"] for p in in_period([{"id": "a", "seenOn": "2026-12-01"}], "2026-11-10", "2026-12-09")]
    ['a']
    """
    return [posting for posting in postings if first_day <= posting["seenOn"] <= last_day]


def merge_duplicates(postings: Iterable[Posting]) -> list[Posting]:
    """One posting per job, in the order of the first copies, like the web's `mergeDuplicates`.

    Each keeps its first copy's fields, and takes the skills of every copy (required if any copy requires
    it), the first salary any copy states and the first seniority that is not unspecified.
    >>> len(merge_duplicates([{"duplicateKey": "acme|dev"}, {"duplicateKey": "acme|dev"}]))
    1
    """
    by_key: dict[str, Posting] = {}
    for posting in postings:
        first = by_key.get(posting["duplicateKey"])
        by_key[posting["duplicateKey"]] = _with_copy(first, posting) if first else _with_copy(posting, None)
    return list(by_key.values())


def _with_copy(first: Posting, copy: Posting | None) -> Posting:
    other = copy or {}
    seniority = first.get("seniority") or "unspecified"
    if seniority == "unspecified":
        seniority = other.get("seniority") or seniority
    listed = {"requirements": first.get("requirements", []) + other.get("requirements", [])}
    return {
        **first,
        "seniority": seniority,
        "salary": first.get("salary") or other.get("salary"),
        "requirements": [{"name": name, "level": level} for name, level in skills_of(listed).values()],
    }


def in_region(postings: Iterable[Posting], region: str) -> list[Posting]:
    """The postings of a region: `brazil` hires in Brazil, `abroad` anywhere else, `all` keeps every one.

    >>> [p["country"] for p in in_region([{"country": "BR"}, {"country": "US"}], "abroad")]
    ['US']
    """
    if region == "all":
        return list(postings)
    in_brazil = region == "brazil"
    return [posting for posting in postings if (posting["country"] == BRAZIL) == in_brazil]


def skills_of(posting: Posting) -> dict[str, tuple[str, str]]:
    """The distinct skills of one posting by key, as (name, level); a skill listed twice is required if
    either listing says so.

    >>> skills_of({"requirements": [{"name": "C#", "level": "desired"}, {"name": "c#", "level": "required"}]})
    {'c#': ('C#', 'required')}
    """
    skills: dict[str, tuple[str, str]] = {}
    for requirement in posting.get("requirements", []):
        key = skill_key(requirement["name"])
        known = skills.get(key)
        if known is not None and known[1] == "required":
            continue
        skills[key] = (known[0] if known else requirement["name"].strip(), requirement["level"])
    return skills


def ranking(postings: Iterable[Posting], owned_keys: set[str]) -> list[SkillDemand]:
    """Every skill asked for, most wanted first: postings, then required count, then name.

    >>> [s.name for s in ranking([{"requirements": [{"name": "SQL", "level": "desired"}]}], set())]
    ['SQL']
    """
    counts: dict[str, list[Any]] = {}
    for posting in postings:
        for key, (name, level) in skills_of(posting).items():
            entry = counts.setdefault(key, [name, 0, 0])
            entry[1 if level == "required" else 2] += 1
    demands = [
        SkillDemand(key, name, required, desired, key in owned_keys)
        for key, (name, required, desired) in counts.items()
    ]
    return sorted(demands, key=lambda skill: (-skill.jobs, -skill.required_in, skill.name.casefold()))


def priorities(skills: Iterable[SkillDemand]) -> list[SkillDemand]:
    """The skills the user lacks, heaviest first.

    >>> [s.name for s in priorities([SkillDemand("a", "A", 0, 1, False), SkillDemand("b", "B", 1, 0, False)])]
    ['B', 'A']
    """
    missing = [skill for skill in skills if not skill.owned]
    return sorted(missing, key=lambda skill: (-skill.weight, skill.name.casefold()))


def pairs(postings: Iterable[Posting]) -> list[tuple[str, str, int]]:
    """Pairs of skills listed by the same posting, most frequent first.

    >>> pairs([{"requirements": [{"name": "SQL", "level": "required"}, {"name": "C#", "level": "required"}]}])
    [('C#', 'SQL', 1)]
    """
    listed = list(postings)
    names = {skill.key: skill.name for skill in ranking(listed, set())}
    counts: Counter[tuple[str, str]] = Counter()
    for posting in listed:
        ordered = sorted((names[key] for key in skills_of(posting)), key=str.casefold)
        counts.update(combinations(ordered, 2))
    counted = [(first, second, count) for (first, second), count in counts.items()]
    return sorted(counted, key=lambda pair: (-pair[2], pair[0].casefold(), pair[1].casefold()))


def pay_bands(postings: Iterable[Posting]) -> list[PayBand]:
    """The stated pay grouped by currency, period and seniority, with the median of each range's middle.

    >>> pay_bands([{"seniority": "mid",
    ...     "salary": {"min": 8000, "max": 12000, "currency": "BRL", "period": "month"}}])
    [PayBand(currency='BRL', period='month', seniority='mid', count=1, median=10000, lowest=8000, highest=12000)]
    """
    groups: dict[tuple[str, str, str], list[dict[str, Any]]] = defaultdict(list)
    for posting in postings:
        pay = posting.get("salary")
        if pay:
            groups[(pay["currency"], pay["period"], posting.get("seniority") or "unspecified")].append(pay)
    bands = [_band(group, ranges) for group, ranges in groups.items()]
    return sorted(bands, key=lambda band: (band.currency, band.period, SENIORITIES.index(band.seniority)))


def _band(group: tuple[str, str, str], ranges: list[dict[str, Any]]) -> PayBand:
    middles = [(pay["min"] + pay["max"]) / 2 for pay in ranges]
    lowest = min(pay["min"] for pay in ranges)
    highest = max(pay["max"] for pay in ranges)
    return PayBand(*group, len(ranges), round(statistics.median(middles)), lowest, highest)


def share_change(
    key: str, now: list[SkillDemand], now_total: int, before: list[SkillDemand], before_total: int
) -> float | None:
    """How much the share of postings asking for a skill moved since the previous period, as a fraction;
    None when the previous period had no posting to compare with.

    >>> share_change("c#", [SkillDemand("c#", "C#", 1, 0, False)], 2, [], 4)
    0.5
    """
    if before_total == 0 or now_total == 0:
        return None
    jobs_now = next((skill.jobs for skill in now if skill.key == key), 0)
    jobs_before = next((skill.jobs for skill in before if skill.key == key), 0)
    return jobs_now / now_total - jobs_before / before_total
