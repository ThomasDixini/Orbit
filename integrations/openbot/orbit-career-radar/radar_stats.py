"""What the sample says about each role: how often it shows up, how it moved, what it asks and how it fits."""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

from radar_files import Posting
from radar_taxonomy import Taxonomy

RECENT_MONTHS = 3
TOP_SKILLS = 8
# "REMOTE (US)" is not open to someone in Brazil; only these wordings are.
OPEN_ABROAD = re.compile(r"(?i)remote[^|]{0,60}\b(worldwide|global|anywhere|latam|latin america|brazil|americas)\b")
APPLY, AIM = 0.6, 0.35


@dataclass(frozen=True)
class RoleStats:
    """One role over the recent months, compared with the months before them."""

    name: str
    postings: int
    share: float
    earlier_share: float | None
    open_abroad: int
    skills: list[tuple[str, float, bool]]

    @property
    def fit(self) -> float:
        """How much of what the role asks the user has, weighing each skill by how often it is asked."""
        total = sum(share for _, share, _ in self.skills)
        return sum(share for _, share, owned in self.skills if owned) / total if total else 0.0

    @property
    def verdict(self) -> str:
        if not self.skills:
            return "sem skills suficientes"
        if self.fit >= APPLY:
            return "você já se aplica"
        return "dá para mirar" if self.fit >= AIM else "distante"


def split(months: dict[str, list[Posting]]) -> tuple[list[Posting], list[Posting]]:
    """The postings of the last three months, and of every month before them."""
    names = sorted(months)
    recent = [posting for name in names[-RECENT_MONTHS:] for posting in months[name]]
    earlier = [posting for name in names[:-RECENT_MONTHS] for posting in months[name]]
    return recent, earlier


def skills_of(postings: list[Posting], taxonomy: Taxonomy, owned: set[str]) -> list[tuple[str, float, bool]]:
    """The skills the postings name most, with the share of postings and whether the user has them."""
    counted = Counter(skill for posting in postings for skill in taxonomy.skills_in(posting["text"]))
    return [(name, number / len(postings), name.lower() in owned) for name, number in counted.most_common(TOP_SKILLS)]


def role_stats(months: dict[str, list[Posting]], taxonomy: Taxonomy, owned: set[str]) -> list[RoleStats]:
    """Every role seen in the recent months, most common first."""
    recent, earlier = split(months)
    named = [(posting, taxonomy.roles_in(posting["text"])) for posting in recent]
    before = Counter(role for posting in earlier for role in taxonomy.roles_in(posting["text"]))
    found = []
    for name, number in Counter(role for _, roles in named for role in roles).most_common():
        postings = [posting for posting, roles in named if name in roles]
        found.append(RoleStats(
            name=name, postings=number, share=number / len(recent),
            earlier_share=before[name] / len(earlier) if earlier else None,
            open_abroad=sum(1 for posting in postings if OPEN_ABROAD.search(posting["header"])),
            skills=skills_of(postings, taxonomy, owned),
        ))
    return found


def new_titles(months: dict[str, list[Posting]], taxonomy: Taxonomy, at_least: int = 3) -> list[tuple[str, int]]:
    """Titles no role covers that showed up several times in the recent months."""
    recent, _ = split(months)
    counted = Counter(title for posting in recent for title in taxonomy.unknown_titles(posting["header"]))
    return [(title, number) for title, number in counted.most_common(15) if number >= at_least]
