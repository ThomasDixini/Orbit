"""Checks a LinkedIn post draft before the user sees it: what would break it, and what would weaken it.

Usage:
    python post_check.py --text-file posts/2026-12-10-minimal-apis.txt [--sources-file trends.json]

With --sources-file, a draft that shares a run of 60 characters with a trending post's excerpt is an error.

The file is relative to the LinkedIn folder (`~/OpenBot/Shared/linkedin` unless ORBIT_LINKEDIN_DIR names
another), and the script refuses a path outside it. Prints one JSON line:
{"errors": [...], "warnings": [...], "stats": {...}}. Fix every error before showing the draft; a warning is
something to keep only on purpose. Exit code 2 with {"error": "..."} means the file could not be read.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

from activity import ActivityError, LinkedInFolder

MAX_CHARACTERS = 3000
FIRST_LINE = 150
MAX_HASHTAGS = 5
LONG_PARAGRAPH = 600
COPY_RUN = 60
PLACEHOLDER_WORD = re.compile(r"\b(TODO|TBD|FIXME|XXX)\b")
PLACEHOLDER_SLOT = re.compile(
    r"\{\{|\}\}|lorem ipsum|[\[<](link|url|nome|name|empresa|company|cargo|role)[\]>]", re.IGNORECASE
)
HASHTAG = re.compile(r"(?<![\w#&])#(\w[\w-]*)")
LINK = re.compile(r"https?://\S+|\bwww\.\S+", re.IGNORECASE)


def placeholders(text: str) -> list[str]:
    """The template slots left in a draft. "TODO" counts only in capitals, so the Portuguese "todo" passes.

    >>> placeholders("O dia todo com [link] e TODO")
    ['[link]', 'TODO']
    """
    found = [*PLACEHOLDER_SLOT.finditer(text), *PLACEHOLDER_WORD.finditer(text)]
    return [match.group(0) for match in sorted(found, key=lambda match: match.start())]


def hashtags(text: str) -> list[str]:
    """The hashtags of a post; the # of C# or F# is not one.

    >>> hashtags("C# e F# no #dotnet e #CSharp")
    ['#dotnet', '#CSharp']
    """
    return ["#" + match.group(1) for match in HASHTAG.finditer(text)]


def paragraphs(text: str) -> list[str]:
    """The blocks of text between blank lines."""
    return [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]


def first_line(text: str) -> str:
    """The line that shows before LinkedIn's "...mais"."""
    return text.splitlines()[0] if text else ""


def errors_of(text: str) -> list[str]:
    """What LinkedIn would refuse, or what must never be published."""
    errors = []
    if not text:
        errors.append("The post is empty")
    if len(text) > MAX_CHARACTERS:
        errors.append(f"LinkedIn takes at most {MAX_CHARACTERS} characters, and the post has {len(text)}")
    return errors + [f'Template text left in the post: "{slot}"' for slot in placeholders(text)]


def warnings_of(text: str) -> list[str]:
    """What tends to make a post read worse."""
    warnings = []
    if len(first_line(text)) > FIRST_LINE:
        warnings.append(
            f"The first line has {len(first_line(text))} characters: about the first {FIRST_LINE} show before '...mais'"
        )
    if len(hashtags(text)) > MAX_HASHTAGS:
        warnings.append(f"{len(hashtags(text))} hashtags: use up to {MAX_HASHTAGS}")
    if LINK.search(text):
        warnings.append("A link in the post: keep it only when the post is about that link")
    long_ones = [part for part in paragraphs(text) if len(part) > LONG_PARAGRAPH]
    return warnings + [f"A paragraph of {len(part)} characters: break it up" for part in long_ones]


def copied_from(text: str, sources: list[str]) -> list[str]:
    """The trending posts a draft repeats: any run of COPY_RUN characters in common with one of them.

    A trend gives the topic and the angle, never the words.

    >>> copied_from("Migrei para Minimal APIs e ganhei clareza nos endpoints do time todo.", ["x" * 5])
    []
    """
    draft = " ".join(text.casefold().split())
    found = []
    for source in sources:
        original = " ".join(source.casefold().split())
        match = SequenceMatcher(None, draft, original, autojunk=False).find_longest_match(0, len(draft), 0, len(original))
        if match.size >= COPY_RUN:
            found.append(original[match.b : match.b + match.size])
    return found


def review(text: str, sources: list[str] | None = None) -> dict[str, object]:
    """The errors, warnings and numbers of a draft.

    >>> review("Uma ideia por post.\\n\\nE uma pergunta no fim? #dotnet")["stats"]["hashtags"]
    ['#dotnet']
    """
    stats = {
        "characters": len(text), "firstLine": len(first_line(text)), "paragraphs": len(paragraphs(text)),
        "hashtags": hashtags(text), "links": len(LINK.findall(text)),
    }
    errors = errors_of(text) + [
        f'Text copied from a trending post: "{run}". Write it in your own words' for run in copied_from(text, sources or [])
    ]
    return {"errors": errors, "warnings": warnings_of(text), "stats": stats}


def read_sources(path: Path) -> list[str]:
    """The excerpts of the trending posts the draft was inspired by, from trends.json."""
    trends = json.loads(path.read_text(encoding="utf-8"))
    return [str(trend["excerpt"]) for trend in trends if trend.get("excerpt")]


def main(argv: list[str] | None = None, folder: LinkedInFolder | None = None) -> int:
    """Checks one draft and prints its JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Check a LinkedIn post draft.")
    parser.add_argument("--text-file", required=True)
    parser.add_argument("--sources-file", help="trends.json: refuse text copied from the trending posts it lists")
    arguments = parser.parse_args(sys.argv[1:] if argv is None else argv)
    try:
        chosen = folder or LinkedInFolder.from_environment()
        sources = read_sources(chosen.file(arguments.sources_file)) if arguments.sources_file else []
        result = review(chosen.file(arguments.text_file).read_text(encoding="utf-8").strip(), sources)
    except (ActivityError, OSError, ValueError, KeyError, TypeError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
