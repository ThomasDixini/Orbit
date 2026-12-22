"""Base resume, per-job tailoring, and the rules that keep a tailored resume truthful.

The base resume holds every fact about the candidate. A tailoring file only chooses, orders and
rephrases those facts for one job; `tailor` refuses anything that would add a fact.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import TypedDict

# Leaves room for small rewording while keeping the resume on the one page the template was made for.
MAX_GROWTH = 1.05
MAX_BULLET_LENGTH = 400
NUMBER = re.compile(r"\d+(?:[.,]\d+)?")
MARKUP = re.compile(r"\*\*|\[([^\]]+)\]\([^)]+\)")


class EntryChoice(TypedDict):
    """A job or project a tailoring keeps, with its bullets in order: {"from": base id, "text"?: rephrasing}."""

    id: str
    bullets: list[dict[str, str]]


class TemplateLayout(TypedDict):
    """Which paragraphs of the Word template are kept as they are and which lend their formatting."""

    headerParagraphs: int
    prototypes: dict[str, int]


class TailoringError(ValueError):
    """A tailoring file that breaks a rule; the message names the offending value."""


@dataclass(frozen=True)
class Bullet:
    id: str
    text: str


@dataclass(frozen=True)
class Entry:
    """A job or project: its heading (titles, dates) is fixed; its bullets are chosen per job."""

    id: str
    heading: str
    bullets: tuple[Bullet, ...]
    description: str = ""
    url: str = ""

    def bullet(self, bullet_id: str) -> Bullet:
        """The entry's bullet with this id; raises when the entry has none."""
        for candidate in self.bullets:
            if candidate.id == bullet_id:
                return candidate
        raise TailoringError(
            f'Expected a bullet of "{self.id}" ({", ".join(b.id for b in self.bullets)}), received "{bullet_id}"'
        )


@dataclass(frozen=True)
class Resume:
    """Everything the document shows, in order; both the base resume and a tailored one have this shape."""

    section_titles: dict[str, str]
    summary: str
    experience: tuple[Entry, ...]
    tech_stack_label: str
    tech_stack: tuple[str, ...]
    projects: tuple[Entry, ...]
    education: tuple[str, ...]


@dataclass(frozen=True)
class BaseResume:
    candidate: str
    template_layout: TemplateLayout
    resume: Resume


@dataclass(frozen=True)
class Tailoring:
    job_id: str
    company: str
    summary: str
    experience: tuple[EntryChoice, ...]
    tech_stack: tuple[str, ...]
    projects: tuple[EntryChoice, ...] = field(default_factory=tuple)
    posting: dict[str, object] = field(default_factory=dict)
    stretch: list[object] = field(default_factory=list)


def visible_text(text: str) -> str:
    """The text a reader sees: markup removed, link labels kept.

    >>> visible_text("Built **APIs** with [Orbit](https://orbit.test)")
    'Built APIs with Orbit'
    """
    return MARKUP.sub(lambda match: match.group(1) or "", text)


def load_base(path: Path) -> BaseResume:
    """Reads base-resume.json.

    >>> base = load_base(Path("base-resume.json"))  # doctest: +SKIP
    """
    data = json.loads(path.read_text(encoding="utf-8"))
    resume = Resume(
        section_titles=dict(data["sectionTitles"]),
        summary=data["summary"],
        experience=tuple(_entry(item) for item in data["experience"]),
        tech_stack_label=data["techStackLabel"],
        tech_stack=tuple(data["techStack"]),
        projects=tuple(_entry(item) for item in data.get("projects", [])),
        education=tuple(data["education"]),
    )
    layout = TemplateLayout(
        headerParagraphs=int(data["template"]["headerParagraphs"]), prototypes=dict(data["template"]["prototypes"])
    )
    return BaseResume(data["candidate"], layout, resume)


def load_tailoring(path: Path) -> Tailoring:
    """Reads the tailoring file an agent wrote for one job.

    >>> tailoring = load_tailoring(Path("li-4100000001.json"))  # doctest: +SKIP
    """
    data = json.loads(path.read_text(encoding="utf-8"))
    return Tailoring(
        job_id=data["jobId"],
        company=data["company"],
        summary=data.get("summary", ""),
        experience=tuple(data["experience"]),
        tech_stack=tuple(data["techStack"]),
        projects=tuple(data.get("projects", [])),
        posting=dict(data.get("posting", {})),
        stretch=list(data.get("stretch", [])),
    )


def _entry(item: dict[str, object]) -> Entry:
    bullets: list[dict[str, str]] = item["bullets"]  # type: ignore[assignment]  # JSON shape
    return Entry(
        id=str(item["id"]),
        heading=str(item["heading"]),
        bullets=tuple(Bullet(bullet["id"], bullet["text"]) for bullet in bullets),
        description=str(item.get("description", "")),
        url=str(item.get("url", "")),
    )


def tailor(base: Resume, tailoring: Tailoring) -> Resume:
    """Applies the tailoring to the base resume, or raises TailoringError when it would add a fact.

    >>> tailored = tailor(base.resume, load_tailoring(path))  # doctest: +SKIP
    """
    summary = _checked_summary(base, tailoring.summary or base.summary)
    experience = _chosen_entries(base.experience, tailoring.experience, require_all=True)
    projects = _chosen_entries(base.projects, tailoring.projects, require_all=False)
    tailored = Resume(
        base.section_titles, summary, experience, base.tech_stack_label,
        _checked_stack(tailoring.tech_stack), projects, base.education,
    )
    _require_length_within(base, tailored)
    return tailored


def _checked_summary(base: Resume, summary: str) -> str:
    all_text = " ".join(_all_texts(base))
    _require_numbers_from(summary, all_text, "the summary")
    return summary


def _chosen_entries(
    entries: tuple[Entry, ...], choices: tuple[EntryChoice, ...], require_all: bool
) -> tuple[Entry, ...]:
    by_id = {entry.id: entry for entry in entries}
    chosen = tuple(_chosen_entry(by_id, choice) for choice in choices)
    missing = set(by_id) - {entry.id for entry in chosen}
    if require_all and missing:
        raise TailoringError(f"Expected every job of the base resume, received none for {sorted(missing)}")
    return chosen


def _chosen_entry(by_id: dict[str, Entry], choice: EntryChoice) -> Entry:
    entry_id = choice["id"]
    if entry_id not in by_id:
        raise TailoringError(f'Expected one of {sorted(by_id)}, received "{entry_id}"')
    entry = by_id[entry_id]
    bullets = tuple(_chosen_bullet(entry, item, position) for position, item in enumerate(choice["bullets"]))
    if not bullets:
        raise TailoringError(f'Expected at least one bullet for "{entry_id}", received none')
    return Entry(entry.id, entry.heading, bullets, entry.description, entry.url)


def _chosen_bullet(entry: Entry, item: dict[str, str], position: int) -> Bullet:
    if "from" not in item:
        return _new_bullet(entry, item, position)
    source = entry.bullet(item["from"])
    text = item.get("text") or source.text
    if len(visible_text(text)) > MAX_BULLET_LENGTH:
        raise TailoringError(
            f'Expected bullet "{source.id}" to have at most {MAX_BULLET_LENGTH} characters, received {len(text)}'
        )
    _require_numbers_from(text, source.text, f'bullet "{source.id}"')
    return Bullet(source.id, text)


def _new_bullet(entry: Entry, item: dict[str, str], position: int) -> Bullet:
    """A bullet written for the posting, with no base bullet behind it: it may carry no number at all."""
    text = item.get("text", "")
    bullet_id = f"{entry.id}-new-{position + 1}"
    if not visible_text(text).strip():
        raise TailoringError(f'Expected a "from" or a "text" for a bullet of "{entry.id}", received neither')
    if len(visible_text(text)) > MAX_BULLET_LENGTH:
        raise TailoringError(
            f'Expected bullet "{bullet_id}" to have at most {MAX_BULLET_LENGTH} characters, received {len(text)}'
        )
    _require_numbers_from(text, "", f'bullet "{bullet_id}"')
    return Bullet(bullet_id, text)


def _require_numbers_from(text: str, source: str, what: str) -> None:
    allowed = set(NUMBER.findall(visible_text(source)))
    invented = [number for number in NUMBER.findall(visible_text(text)) if number not in allowed]
    if invented:
        raise TailoringError(f"Expected {what} to keep the numbers of the base resume, received new ones {invented}")


def _checked_stack(stack: tuple[str, ...]) -> tuple[str, ...]:
    """The stack may name skills the base lacks: the resume is built to win interviews, so it mirrors the posting."""
    if not stack:
        raise TailoringError("Expected a non-empty tech stack, received none")
    return stack


def _require_length_within(base: Resume, tailored: Resume) -> None:
    base_length = sum(len(visible_text(text)) for text in _all_texts(base))
    tailored_length = sum(len(visible_text(text)) for text in _all_texts(tailored))
    if tailored_length > base_length * MAX_GROWTH:
        raise TailoringError(
            f"Expected at most {int(base_length * MAX_GROWTH)} characters so the resume keeps its one page, "
            f"received {tailored_length}; drop or shorten bullets"
        )


def _all_texts(resume: Resume) -> list[str]:
    texts = [resume.summary, ", ".join(resume.tech_stack), *resume.education]
    for entry in (*resume.experience, *resume.projects):
        texts += [entry.heading, entry.description, *(bullet.text for bullet in entry.bullets)]
    return texts
