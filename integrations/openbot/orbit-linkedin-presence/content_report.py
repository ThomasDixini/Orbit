"""Writes the LinkedIn report: how the user's posts did, what the agent did, and how often the profile is found.

Usage:
    python content_report.py [--days 90] [--today 2026-12-09] > ~/OpenBot/Shared/linkedin/report-2026-12-09.md

It reads `activity.jsonl` in the LinkedIn folder (`~/OpenBot/Shared/linkedin` unless ORBIT_LINKEDIN_DIR names
another). A post's engagement is its reactions, comments and reposts per impression, from the last reading of
its numbers. Prints Markdown in UTF-8; exit code 2 means the log could not be read.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

from activity import ActivityLog, Entry, LinkedInFolder

WEEKDAYS = ("segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo")
FORMATS = {
    "text": "Texto", "image": "Imagem", "document": "Documento", "video": "Vídeo", "poll": "Enquete",
    "article": "Artigo",
}
FEW_POSTS = 5
PROFILE_ROWS = 8
TITLE_LENGTH = 60
MEASURE_AFTER_DAYS = 2


@dataclass(frozen=True)
class PostResult:
    """One of the user's posts with the last reading of its numbers."""

    post_id: str
    title: str
    day: str
    hour: int
    pillar: str
    format: str
    impressions: int
    reactions: int
    comments: int
    reposts: int

    @property
    def rate(self) -> float:
        """Reactions, comments and reposts per impression.

        >>> PostResult("p", "t", "2026-12-01", 9, "", "Texto", 200, 6, 3, 1).rate
        0.05
        """
        if self.impressions == 0:
            return 0.0
        return (self.reactions + self.comments + self.reposts) / self.impressions


@dataclass(frozen=True)
class Window:
    """The days the report looks at, as yyyy-MM-dd."""

    first: str
    last: str

    @classmethod
    def ending(cls, today: date, days: int) -> Window:
        """The last `days` days up to today.

        >>> Window.ending(date(2026, 12, 9), 90).first
        '2026-09-11'
        """
        return cls((today - timedelta(days=days - 1)).isoformat(), today.isoformat())

    def holds(self, entry: Entry) -> bool:
        """Whether an action counts on a day of the window."""
        return self.first <= entry["day"] <= self.last


def day_label(day: str) -> str:
    """A day the way the report shows it.

    >>> day_label("2026-12-09")
    '09/12/2026'
    """
    year, month, day_of_month = day.split("-")
    return f"{day_of_month}/{month}/{year}"


def number(value: float) -> str:
    """A whole number with the Brazilian thousands separator.

    >>> number(12340)
    '12.340'
    """
    return f"{round(value):,}".replace(",", ".")


def percent(rate: float) -> str:
    """A rate as a Brazilian percentage with one decimal.

    >>> percent(0.0312)
    '3,1%'
    """
    return f"{rate * 100:.1f}%".replace(".", ",")


def title_of(post: Entry) -> str:
    """The post's first line, cut to fit a table.

    >>> title_of({"target": "p", "text": "Uma linha curta\\nO resto"})
    'Uma linha curta'
    """
    first = (post.get("text") or post["target"]).strip().splitlines()[0]
    return first if len(first) <= TITLE_LENGTH else first[: TITLE_LENGTH - 1].rstrip() + "…"


def period_of(hour: int) -> str:
    """The part of the day a post went out.

    >>> period_of(8)
    'manhã (até 12h)'
    """
    if hour < 12:
        return "manhã (até 12h)"
    if hour < 18:
        return "tarde (12h às 18h)"
    return "noite (depois das 18h)"


def weekday_of(day: str) -> str:
    """The weekday of a yyyy-MM-dd day, in Portuguese."""
    return WEEKDAYS[date.fromisoformat(day).weekday()]


def result_of(post: Entry, reading: Entry) -> PostResult:
    """A post joined with the last reading of its numbers."""
    moment = post.get("scheduledFor") or post["at"]
    return PostResult(
        post_id=post["target"], title=title_of(post), day=post["day"], hour=int(moment[11:13]),
        pillar=post.get("pillar") or "Sem pilar", format=FORMATS.get(post.get("format") or "text", "Texto"),
        impressions=reading["impressions"], reactions=reading["reactions"], comments=reading["comments"],
        reposts=reading["reposts"],
    )


def cell(text: str) -> str:
    """Text that cannot break a Markdown table."""
    return text.replace("|", "\\|").replace("\n", " ")


def table(header: list[str], rows: list[list[str]]) -> list[str]:
    """A Markdown table."""
    lines = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    return lines + ["| " + " | ".join(cell(value) for value in row) + " |" for row in rows]


def summary_section(posts: list[Entry], results: list[PostResult], inside: list[Entry]) -> list[str]:
    """How many posts went out, how they did, and how much the agent engaged."""
    done = {kind: sum(1 for entry in inside if entry["kind"] == kind) for kind in ("comment", "reply", "reaction")}
    lines = ["## Resumo", "", f"- Posts: {len(posts)} ({len(results)} com métricas)"]
    if results:
        impressions = number(sum(result.impressions for result in results))
        lines.append(f"- Impressões: {impressions} · engajamento mediano: {percent(median(r.rate for r in results))}")
    lines.append(f"- Comentários: {done['comment']} · respostas: {done['reply']} · reações: {done['reaction']}")
    if len(results) < FEW_POSTS:
        lines += ["", f"Com menos de {FEW_POSTS} posts com métricas, as comparações abaixo são só um indício."]
    return [*lines, ""]


def posts_section(results: list[PostResult]) -> list[str]:
    """Every post with numbers, the most engaging first."""
    header = ["Dia", "Post", "Pilar", "Formato", "Impressões", "Reações", "Comentários", "Reposts", "Engajamento"]
    rows = [
        [day_label(r.day), r.title, r.pillar, r.format, number(r.impressions), number(r.reactions),
         number(r.comments), number(r.reposts), percent(r.rate)]
        for r in sorted(results, key=lambda result: result.rate, reverse=True)
    ]
    return ["## Posts", "", *table(header, rows), ""]


def group_section(title: str, results: list[PostResult], label_of: Callable[[PostResult], str]) -> list[str]:
    """The median engagement and impressions of the posts that share a pillar, a format, a weekday or a time."""
    grouped: dict[str, list[PostResult]] = {}
    for result in results:
        grouped.setdefault(label_of(result), []).append(result)
    ranked = sorted(grouped.items(), key=lambda item: median(r.rate for r in item[1]), reverse=True)
    rows = [
        [label, str(len(group)), percent(median(r.rate for r in group)), number(median(r.impressions for r in group))]
        for label, group in ranked
    ]
    header = [title.capitalize(), "Posts", "Engajamento mediano", "Impressões medianas"]
    return [f"## Por {title}", "", *table(header, rows), ""]


GROUPS: tuple[tuple[str, Callable[[PostResult], str]], ...] = (
    ("pilar", lambda result: result.pillar),
    ("formato", lambda result: result.format),
    ("dia da semana", lambda result: weekday_of(result.day)),
    ("horário", lambda result: period_of(result.hour)),
)


def missing_section(posts: list[Entry], readings: dict[str, Entry], last: str) -> list[str]:
    """The posts old enough to have numbers that were never read."""
    cutoff = (date.fromisoformat(last) - timedelta(days=MEASURE_AFTER_DAYS)).isoformat()
    waiting = [post for post in posts if post["target"] not in readings and post["day"] <= cutoff]
    if not waiting:
        return []
    lines = [f"- {day_label(post['day'])}: {title_of(post)} (`{post['target']}`)" for post in waiting]
    return ["## Sem métricas", "", *lines, ""]


def profile_section(inside: list[Entry]) -> list[str]:
    """The last readings of how often the profile was seen and found."""
    readings = sorted((entry for entry in inside if entry["kind"] == "profile"), key=lambda entry: entry["at"])
    if not readings:
        return ["## Perfil", "", "Nenhuma leitura do perfil no período.", ""]
    rows = [
        [day_label(entry["day"]), number(entry["profileViews"]), number(entry["searchAppearances"])]
        for entry in readings[-PROFILE_ROWS:]
    ]
    return ["## Perfil", "", *table(["Dia", "Visualizações do perfil", "Aparições em pesquisas"], rows), ""]


def build_report(entries: list[Entry], window: Window) -> str:
    """The whole report for the window, in Portuguese Markdown."""
    inside = [entry for entry in entries if window.holds(entry)]
    posts = [entry for entry in inside if entry["kind"] == "post"]
    readings = {e["target"]: e for e in entries if e["kind"] == "metrics" and e["day"] <= window.last}
    results = [result_of(post, readings[post["target"]]) for post in posts if post["target"] in readings]
    lines = [f"# LinkedIn: {day_label(window.first)} a {day_label(window.last)}", ""]
    lines += summary_section(posts, results, inside)
    if results:
        lines += posts_section(results)
        for title, label_of in GROUPS:
            lines += group_section(title, results, label_of)
    lines += missing_section(posts, readings, window.last) + profile_section(inside)
    return "\n".join(lines).rstrip() + "\n"


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Report how the user's LinkedIn posts did.")
    parser.add_argument("--days", type=int, default=90, help="How many days to look back, today included")
    parser.add_argument("--today", type=date.fromisoformat, default=date.today(), help="yyyy-MM-dd")
    arguments = parser.parse_args(argv)
    if arguments.days < 1:
        parser.error(f"Expected --days of at least 1, received {arguments.days}")
    return arguments


def main(argv: list[str] | None = None, folder: LinkedInFolder | None = None) -> int:
    """Prints the report; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    try:
        entries = ActivityLog.in_folder(folder or LinkedInFolder.from_environment()).entries()
        report = build_report(entries, Window.ending(arguments.today, arguments.days))
    except (OSError, ValueError, KeyError) as error:
        print(f"Could not read the activity log: {error}", file=sys.stderr)
        return 2
    sys.stdout.write(report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
