"""Checks the values an agent passes to activity.py, so a wrong one is refused with the value and the shape expected.

Usage:
    require_link("https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/")
    require_post_id("2026-12-10-minimal-apis")
"""

from __future__ import annotations

import re
from datetime import datetime

POST_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,79}")
LINKEDIN_LINK = re.compile(r"https://([a-z]{2,3}\.|www\.)?linkedin\.com/\S+")
TOPIC_SOURCES = ("ideas", "trend", "news", "market", "other")


class ActivityError(Exception):
    """An action the script refuses, with the value that broke the rule."""


def require_link(value: str | None) -> str:
    """A LinkedIn link, the only target a comment, a reply, a reaction, a message or an invitation can have."""
    link = (value or "").strip()
    if not LINKEDIN_LINK.fullmatch(link):
        raise ActivityError(
            f'Expected --target to be a LinkedIn link such as https://www.linkedin.com/feed/update/..., '
            f'received "{value}"'
        )
    return link


def require_post_id(value: str | None) -> str:
    """The id of one of the user's posts: the name of its text file, without .txt."""
    if not value or not POST_ID.fullmatch(value):
        raise ActivityError(
            f'Expected --target to be a post id of lowercase letters, digits and dashes like 2026-12-10-minimal-apis, '
            f'received "{value}"'
        )
    return value


def require_choice(value: str, choices: tuple[str, ...], option: str) -> str:
    """One of the values an option takes."""
    if value not in choices:
        raise ActivityError(f'Expected {option} to be one of {", ".join(choices)}, received "{value}"')
    return value


def require_words(value: str | None, option: str, limit: int) -> str:
    """A short note about a trending post: the topic or the angle."""
    words = " ".join((value or "").split())
    if not words or len(words) > limit:
        raise ActivityError(f"Expected {option} of 1-{limit} characters, received {len(words)}")
    return words


def require_topic_source(value: str) -> str:
    """Where the topic of a post came from, or nothing for a post that does not say."""
    return value if not value else require_choice(value, TOPIC_SOURCES, "--topic-source")


def require_count(value: int | None, option: str) -> int:
    """A number read on LinkedIn: whole and not negative."""
    if value is None or value < 0:
        raise ActivityError(f"Expected {option} as a whole number of at least 0, received {value}")
    return value


def require_schedule(value: str | None, now: datetime) -> str:
    """When a post goes out, as yyyy-MM-ddTHH:mm: the time given, or now."""
    if not value:
        return now.strftime("%Y-%m-%dT%H:%M")
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M").strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        raise ActivityError(f'Expected --scheduled-for as yyyy-MM-ddTHH:mm, received "{value}"') from None
