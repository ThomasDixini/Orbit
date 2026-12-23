"""Keeps the log of what the agent did on LinkedIn for the user, and refuses what would break its rules.

Usage:
    python activity.py today
    python activity.py check --kind comment --target "<post link>" --text-file drafts/2026-12-09-c1.txt
    python activity.py record --kind comment --target "<post link>" --text-file drafts/2026-12-09-c1.txt
    python activity.py record --kind reply --target "<comment link>" --text-file drafts/2026-12-09-r1.txt
    python activity.py record --kind reaction --target "<post link>" --reaction insightful
    python activity.py record --kind message --target "<conversation link>" --text-file drafts/2026-12-09-m1.txt
    python activity.py record --kind invitation --target "<profile link>"
    python activity.py record --kind post --target 2026-12-10-minimal-apis \
        --text-file posts/2026-12-10-minimal-apis.txt --pillar "Backend .NET" --format text \
        --scheduled-for 2026-12-10T08:30 --topic-source trend
    python activity.py record --kind trend --target "<trending post link>" --topic "Minimal APIs" \
        --angle "a mistake and its lesson" --reactions 840 --comments 96
    python activity.py record --kind metrics --target 2026-12-10-minimal-apis --impressions 1200 \
        --reactions 30 --comments 4 --reposts 1 --profile-views 15
    python activity.py record --kind profile --profile-views 85 --search-appearances 40
    python activity.py record --kind recruiter --target "<conversation link>" --topic "Backend Python, Acme" \
        --angle "found the profile searching for Python"

Every path is relative to the LinkedIn folder (`~/OpenBot/Shared/linkedin` unless ORBIT_LINKEDIN_DIR names
another), and the script refuses a path outside it. The log is `activity.jsonl` there, one action per line, and
`preferences.json` may set `dailyLimits`. `check` and `record` refuse:
- more posts, comments, replies, reactions, messages or accepted invitations in a day than the limits allow. A
  post counts on the day it is scheduled for;
- a second comment, reply or reaction on the same post or comment, whatever shape its link has, or a second
  accepted invitation from the same person;
- a text too close to one already used: a post of the last year, a comment or reply of the last 90 days.

Prints one JSON line. `check` answers {"allowed": true, ...} or {"allowed": false, "reason": "..."}, `record`
answers {"recorded": {...}}, and `today` gives the day's counts, the posts of the week and the posts whose metrics
are due. Exit code 2 with {"error": "..."} means wrong input or, for `record`, a refused action.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections.abc import Callable
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from pathlib import Path
from typing import TypedDict, cast
from urllib.parse import unquote, urlsplit

from activity_inputs import (
    TOPIC_SOURCES,
    ActivityError,
    require_choice,
    require_count,
    require_link,
    require_post_id,
    require_schedule,
    require_topic_source,
    require_words,
)

FOLDER_VARIABLE = "ORBIT_LINKEDIN_DIR"
DEFAULT_FOLDER = Path.home() / "OpenBot" / "Shared" / "linkedin"
LOG = "activity.jsonl"
PREFERENCES = "preferences.json"
LIMITED_KINDS = ("post", "comment", "reply", "reaction", "message", "invitation")
LIMIT_NAMES = {
    "post": "posts", "comment": "comments", "reply": "replies", "reaction": "reactions", "message": "messages",
    "invitation": "invitations",
}
DEFAULT_LIMITS = {"post": 1, "comment": 5, "reply": 20, "reaction": 20, "message": 20, "invitation": 30}
DONE = {
    "post": "recorded the post", "comment": "commented on", "reply": "replied to", "reaction": "reacted to",
    "message": "messaged in", "invitation": "accepted the invitation of",
}
# A conversation gets many messages over time, so only messages may share a target.
REPEATABLE_TARGET_KINDS = ("message",)
MAX_TEXT = {"post": 3000, "comment": 1250, "reply": 1250, "message": 1250}
TEXT_MEMORY_DAYS = {"post": 365, "comment": 90, "reply": 90}
SIMILARITY = 0.9
FORMATS = ("text", "image", "document", "video", "poll", "article")
REACTIONS = ("like", "celebrate", "support", "love", "insightful", "funny")
MAX_TREND_WORDS = 200
# A comment's id in both shapes LinkedIn writes: comment:(activity:<post>,<id>) and fsd_comment:(<id>,<post>).
COMMENT_ID = re.compile(r"urn:li:(?:comment:\([^)]*?,\s*|fsd_comment:\()(\d{10,})")
# The link of an answer inside a thread names the thread's first comment too; the answer is the one replied to.
REPLY_PARAMETER = re.compile(r"(?:dashR|r)eplyUrn=")
POST_URN = re.compile(r"(activity|ugcPost|share)[:-](\d{10,})")


class Entry(TypedDict, total=False):
    """One line of activity.jsonl. `day` is the day the action counts on, as yyyy-MM-dd."""

    kind: str
    target: str
    day: str
    at: str
    text: str
    pillar: str
    format: str
    language: str
    scheduledFor: str
    topicSource: str
    topic: str
    angle: str
    reaction: str
    url: str
    impressions: int
    reactions: int
    comments: int
    reposts: int
    profileViews: int
    searchAppearances: int


class LinkedInFolder:
    """The one folder the scripts read and write.

    The arguments come from an agent, so a wrong or crafted path must not reach any other file.
    """

    def __init__(self, root: Path) -> None:
        self.root = root.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> LinkedInFolder:
        """The folder named by ORBIT_LINKEDIN_DIR, or the shared OpenBot LinkedIn folder."""
        return cls(Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER))

    def file(self, argument: str) -> Path:
        """The path an argument names, which must stay inside the folder.

        >>> LinkedInFolder(Path("linkedin")).file("../resume/base-resume.json")  # doctest: +ELLIPSIS
        Traceback (most recent call last):
        activity_inputs.ActivityError: Expected a path inside ...
        """
        path = (self.root / Path(argument).expanduser()).resolve()
        if not path.is_relative_to(self.root):
            raise ActivityError(f'Expected a path inside "{self.root}", received "{argument}"')
        return path


class ActivityLog:
    """activity.jsonl: one line per action, only ever appended to."""

    def __init__(self, path: Path) -> None:
        self.path = path

    @classmethod
    def in_folder(cls, folder: LinkedInFolder) -> ActivityLog:
        """The log of a LinkedIn folder."""
        return cls(folder.root / LOG)

    def entries(self) -> list[Entry]:
        """Every action recorded, oldest first; none when the log does not exist yet."""
        if not self.path.is_file():
            return []
        lines = self.path.read_text(encoding="utf-8").splitlines()
        return [cast(Entry, json.loads(line)) for line in lines if line.strip()]

    def append(self, entry: Entry) -> None:
        """Adds one action to the end of the log."""
        with self.path.open("a", encoding="utf-8") as log:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")


def stamp(now: datetime) -> str:
    """The moment an action was recorded, to the second."""
    return now.isoformat(timespec="seconds")


def days_before(day: str, days: int) -> str:
    """The day a number of days before another, both as yyyy-MM-dd.

    >>> days_before("2026-12-09", 7)
    '2026-12-02'
    """
    return (date.fromisoformat(day) - timedelta(days=days)).isoformat()


def target_key(target: str) -> str:
    """One key per LinkedIn post or comment, whatever shape its link has.

    >>> target_key("https://www.linkedin.com/posts/ana_dotnet-activity-7401234567890123456-AbCd?utm_source=x")
    'activity:7401234567890123456'
    >>> target_key("https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/")
    'activity:7401234567890123456'
    """
    link = unquote(target)
    comment = COMMENT_ID.search(REPLY_PARAMETER.split(link)[-1]) or COMMENT_ID.search(link)
    if comment:
        return f"comment:{comment.group(1)}"
    post = POST_URN.search(link)
    if post:
        return f"{post.group(1)}:{post.group(2)}"
    parts = urlsplit(link)
    return f"{parts.netloc.lower()}{parts.path.rstrip('/')}" if parts.netloc else link.strip().lower()


def text_key(text: str) -> str:
    """The text as compared: case and spacing do not count.

    >>> text_key("Ótimo  ponto,\\n Ana")
    'ótimo ponto, ana'
    """
    return " ".join(text.casefold().split())


def read_text(folder: LinkedInFolder, argument: str | None, kind: str, required: bool) -> str:
    """The exact text of a post, comment or reply, from a UTF-8 file in the LinkedIn folder.

    Only `record` requires it: `check` without a text answers for the target and the limit alone.
    """
    if not argument:
        if required:
            raise ActivityError(f"Expected --text-file with the {kind}'s exact text")
        return ""
    text = folder.file(argument).read_text(encoding="utf-8").strip()
    if not text or len(text) > MAX_TEXT[kind]:
        raise ActivityError(f"Expected a {kind} of 1-{MAX_TEXT[kind]} characters, received {len(text)}")
    return text


def post_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """One of the user's posts, counted on the day it is scheduled for."""
    schedule = require_schedule(arguments.scheduled_for, now)
    return Entry(
        kind="post", target=require_post_id(arguments.target), day=schedule[:10], at=stamp(now),
        text=read_text(folder, arguments.text_file, "post", arguments.command == "record"), scheduledFor=schedule,
        pillar=arguments.pillar,
        format=require_choice(arguments.format, FORMATS, "--format"), language=arguments.language,
        topicSource=require_topic_source(arguments.topic_source),
    )


def text_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A comment on someone's post, a reply to a comment on the user's post, or a reply in a conversation."""
    return Entry(
        kind=arguments.kind, target=require_link(arguments.target), day=now.date().isoformat(), at=stamp(now),
        text=read_text(folder, arguments.text_file, arguments.kind, arguments.command == "record"),
    )


def reaction_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A reaction to someone's post."""
    return Entry(
        kind="reaction", target=require_link(arguments.target), day=now.date().isoformat(), at=stamp(now),
        reaction=require_choice(arguments.reaction, REACTIONS, "--reaction"),
    )


def invitation_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A connection request someone sent the user, accepted: its target is that person's profile link."""
    return Entry(kind="invitation", target=require_link(arguments.target), day=now.date().isoformat(), at=stamp(now))


def trend_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A trending post seen in the user's area: what it was about, why it worked, and how well it did."""
    return Entry(
        kind="trend", target=require_link(arguments.target), day=now.date().isoformat(), at=stamp(now),
        topic=require_words(arguments.topic, "--topic", MAX_TREND_WORDS),
        angle=require_words(arguments.angle, "--angle", MAX_TREND_WORDS),
        reactions=require_count(arguments.reactions, "--reactions"),
        comments=require_count(arguments.comments, "--comments"),
    )


def recruiter_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A recruiter or company that wrote to the user first: the job in `topic`, how they got there in `angle`."""
    return Entry(
        kind="recruiter", target=require_link(arguments.target), day=now.date().isoformat(), at=stamp(now),
        topic=require_words(arguments.topic, "--topic", MAX_TREND_WORDS),
        angle=require_words(arguments.angle, "--angle", MAX_TREND_WORDS),
    )


def metrics_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A reading of one post's numbers. The last reading of a post is the one that counts."""
    return Entry(
        kind="metrics", target=require_post_id(arguments.target), day=now.date().isoformat(), at=stamp(now),
        url=require_link(arguments.url) if arguments.url else "",
        impressions=require_count(arguments.impressions, "--impressions"),
        reactions=require_count(arguments.reactions, "--reactions"),
        comments=require_count(arguments.comments, "--comments"),
        reposts=require_count(arguments.reposts, "--reposts"),
        profileViews=require_count(arguments.profile_views or 0, "--profile-views"),
    )


def profile_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """A reading of how often the profile is seen and found, as LinkedIn's dashboard shows it."""
    return Entry(
        kind="profile", target="profile", day=now.date().isoformat(), at=stamp(now),
        profileViews=require_count(arguments.profile_views, "--profile-views"),
        searchAppearances=require_count(arguments.search_appearances, "--search-appearances"),
    )


Builder = Callable[[argparse.Namespace, LinkedInFolder, datetime], Entry]
BUILDERS: dict[str, Builder] = {
    "post": post_entry, "comment": text_entry, "reply": text_entry, "reaction": reaction_entry,
    "message": text_entry, "invitation": invitation_entry, "metrics": metrics_entry, "profile": profile_entry,
    "trend": trend_entry, "recruiter": recruiter_entry,
}


def over_limit(entry: Entry, same_kind: list[Entry], limit: int) -> str | None:
    """Why the day's limit for this kind of action is already reached, if it is."""
    done = sum(1 for previous in same_kind if previous["day"] == entry["day"])
    if done < limit:
        return None
    return f"Daily limit reached: {done} of {limit} {LIMIT_NAMES[entry['kind']]} on {entry['day']}"


def repeated_target(entry: Entry, same_kind: list[Entry]) -> str | None:
    """Why this post, comment or person was already acted on, if it was."""
    if entry["kind"] in REPEATABLE_TARGET_KINDS:
        return None
    key = target_key(entry["target"])
    previous = next((done for done in same_kind if target_key(done["target"]) == key), None)
    if previous is None:
        return None
    return f'Already {DONE[entry["kind"]]} "{entry["target"]}" on {previous["day"]}'


def similar(first: str, second: str) -> bool:
    """Whether two texts are nearly the same, as a copy with a word or two changed is.

    >>> similar("ótimo ponto sobre filas", "ótimo ponto sobre as filas")
    True
    """
    return SequenceMatcher(None, first, second).ratio() >= SIMILARITY


def repeated_text(entry: Entry, same_kind: list[Entry]) -> str | None:
    """Why this text is too close to one used recently, if it is."""
    if entry["kind"] not in TEXT_MEMORY_DAYS or not entry.get("text"):
        return None
    since = days_before(entry["day"], TEXT_MEMORY_DAYS[entry["kind"]])
    text = text_key(entry["text"])
    recent = (done for done in same_kind if done["day"] >= since and "text" in done)
    previous = next((done for done in recent if similar(text_key(done["text"]), text)), None)
    if previous is None:
        return None
    return (
        f'Expected a text written for this {entry["kind"]}, but it repeats the one for "{previous["target"]}" '
        f'of {previous["day"]}'
    )


def refusal(entry: Entry, history: list[Entry], limits: dict[str, int]) -> str | None:
    """Why an action must not happen, or None when it may.

    Readings of metrics and of the profile, and the trending posts seen, are never refused.
    """
    if entry["kind"] not in LIMITED_KINDS:
        return None
    same_kind = [previous for previous in history if previous["kind"] == entry["kind"]]
    return (
        over_limit(entry, same_kind, limits[entry["kind"]])
        or repeated_target(entry, same_kind)
        or repeated_text(entry, same_kind)
    )


def read_limits(folder: LinkedInFolder) -> dict[str, int]:
    """The daily limits of preferences.json's `dailyLimits`, or the defaults."""
    path = folder.root / PREFERENCES
    chosen = json.loads(path.read_text(encoding="utf-8")).get("dailyLimits", {}) if path.is_file() else {}
    return {kind: int(chosen.get(LIMIT_NAMES[kind], DEFAULT_LIMITS[kind])) for kind in LIMITED_KINDS}


def done_on(history: list[Entry], kind: str, day: str) -> int:
    """How many actions of a kind count on a day."""
    return sum(1 for entry in history if entry["kind"] == kind and entry["day"] == day)


def posts_in_week(history: list[Entry], day: date) -> int:
    """How many posts count in the week, Monday to Sunday, of a day."""
    monday = day - timedelta(days=day.weekday())
    week = {(monday + timedelta(days=offset)).isoformat() for offset in range(7)}
    return sum(1 for entry in history if entry["kind"] == "post" and entry["day"] in week)


def metrics_due(history: list[Entry], day: date) -> list[str]:
    """The posts of 1 to 30 days ago whose numbers are old: a day old in a post's first week, then a week old.

    A post that takes off does it in its first days, so those are read every day.
    """
    today = day.isoformat()
    measured = {entry["target"]: entry["day"] for entry in history if entry["kind"] == "metrics"}
    published = [
        entry for entry in history
        if entry["kind"] == "post" and days_before(today, 30) <= entry["day"] <= days_before(today, 1)
    ]
    return [
        post["target"] for post in published
        if measured.get(post["target"], "") <= days_before(today, 1 if post["day"] >= days_before(today, 7) else 7)
    ]


def day_summary(history: list[Entry], limits: dict[str, int], day: date) -> dict[str, object]:
    """What a run needs to plan a day: what is done and left, and what to measure."""
    done = {kind: done_on(history, kind, day.isoformat()) for kind in LIMITED_KINDS}
    profile_days = [entry["day"] for entry in history if entry["kind"] == "profile"]
    return {
        "day": day.isoformat(), "done": done,
        "left": {kind: max(0, limits[kind] - done[kind]) for kind in LIMITED_KINDS},
        "postsThisWeek": posts_in_week(history, day), "metricsDue": metrics_due(history, day),
        "lastProfileReading": max(profile_days, default=""),
    }


def build_entry(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> Entry:
    """The log line an action would add."""
    if arguments.kind is None:
        raise ActivityError(f"Expected --kind, one of {', '.join(BUILDERS)}")
    return BUILDERS[arguments.kind](arguments, folder, now)


def check(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> dict[str, object]:
    """Whether an action may happen, without recording it."""
    entry = build_entry(arguments, folder, now)
    history = ActivityLog.in_folder(folder).entries()
    limits = read_limits(folder)
    reason = refusal(entry, history, limits)
    if reason is not None:
        return {"allowed": False, "reason": reason}
    if entry["kind"] not in LIMITED_KINDS:
        return {"allowed": True}
    return {"allowed": True, "left": limits[entry["kind"]] - done_on(history, entry["kind"], entry["day"])}


def record(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> dict[str, object]:
    """Adds an action the user approved and LinkedIn confirmed, unless a rule refuses it."""
    entry = build_entry(arguments, folder, now)
    log = ActivityLog.in_folder(folder)
    reason = refusal(entry, log.entries(), read_limits(folder))
    if reason is not None:
        raise ActivityError(reason)
    log.append(entry)
    return {"recorded": {key: value for key, value in entry.items() if key != "text"}}


def today(arguments: argparse.Namespace, folder: LinkedInFolder, now: datetime) -> dict[str, object]:
    """The summary of the current day."""
    return day_summary(ActivityLog.in_folder(folder).entries(), read_limits(folder), now.date())


COMMANDS = {"check": check, "record": record, "today": today}


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Log the agent's LinkedIn actions and enforce their limits.")
    parser.add_argument("command", choices=tuple(COMMANDS))
    parser.add_argument("--kind", choices=tuple(BUILDERS))
    parser.add_argument(
        "--target", help="Post, comment, conversation or profile link, or the id of one of the user's posts"
    )
    parser.add_argument("--text-file", help="The exact text, in a UTF-8 file inside the LinkedIn folder")
    parser.add_argument("--scheduled-for", help="When a post goes out, as yyyy-MM-ddTHH:mm")
    parser.add_argument("--pillar", default="")
    parser.add_argument("--format", default="text")
    parser.add_argument("--language", default="")
    parser.add_argument("--reaction", default="like")
    parser.add_argument(
        "--topic-source", default="", help=f"Where a post's topic came from: {', '.join(TOPIC_SOURCES)}"
    )
    parser.add_argument("--topic", default="", help="What a trending post, or a recruiter's job, is about")
    parser.add_argument("--angle", default="", help="Why a trending post worked, or how a recruiter got to the user")
    parser.add_argument("--url", default="", help="The link of the user's post, for metrics")
    counts = ("--impressions", "--reactions", "--comments", "--reposts", "--profile-views", "--search-appearances")
    for option in counts:
        parser.add_argument(option, type=int)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None, folder: LinkedInFolder | None = None, now: datetime | None = None) -> int:
    """Runs one command and prints its JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    chosen_folder = folder or LinkedInFolder.from_environment()
    try:
        result = COMMANDS[arguments.command](arguments, chosen_folder, now or datetime.now().astimezone())
    except (ActivityError, OSError, ValueError, KeyError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
