"""Says what a post is made of, so the report can tell what the posts that travel have in common.

A pillar or a weekday says little about why one post reached 20 times more people than the others. The first
line, the length and the close say more, and they are things the next post can copy without copying the topic.

Usage:
    hook_of("Vocês viram a falha no PHP?\\n...")   # 'pergunta'
    breakouts([(24000, "a"), (90, "b"), (110, "c")])   # ['a']
"""

from __future__ import annotations

import re
from statistics import median

BREAKOUT_TIMES = 3
SHORT_POST, LONG_POST = 600, 1200
HASHTAG_LINE = re.compile(r"^(#\w+\s*)+$")
FIRST_PERSON = re.compile(r"\b(eu|meu|minha|me|formei|hospedei|aprendi|separei|errei|passei|i|my)\b", re.IGNORECASE)


def body_lines(text: str) -> list[str]:
    """The lines of a post without the blank ones and the hashtags at the end.

    >>> body_lines("Um\\n\\nDois\\n#dotnet #csharp")
    ['Um', 'Dois']
    """
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return [line for line in lines if not HASHTAG_LINE.match(line)]


def hook_of(text: str) -> str:
    """The kind of first line a post opens with.

    >>> [hook_of(t) for t in ("Já viram isso?", "Uma CVE com nota 9.1 saiu", "Errei no deploy", "O C# segue vivo")]
    ['pergunta', 'número', 'história pessoal', 'afirmação']
    """
    first = (body_lines(text) or [""])[0]
    if "?" in first:
        return "pergunta"
    if re.search(r"(?<![\w#.])\d", first):
        return "número"
    return "história pessoal" if FIRST_PERSON.search(first) else "afirmação"


def length_of(text: str) -> str:
    """How long a post is, in the three sizes the report compares.

    >>> (length_of("x" * 100), length_of("x" * 900), length_of("x" * 2000))
    ('curto (até 600)', 'médio (600 a 1.200)', 'longo (mais de 1.200)')
    """
    size = len(text.strip())
    if size <= SHORT_POST:
        return "curto (até 600)"
    return "médio (600 a 1.200)" if size <= LONG_POST else "longo (mais de 1.200)"


def close_of(text: str) -> str:
    """Whether a post ends by asking the readers something.

    >>> (close_of("Uso Dapper.\\nE vocês?\\n#dotnet"), close_of("Uso Dapper."))
    ('termina com pergunta', 'termina sem pergunta')
    """
    last = (body_lines(text) or [""])[-1]
    return "termina com pergunta" if "?" in last else "termina sem pergunta"


def breakouts(reach: list[tuple[int, str]]) -> list[str]:
    """The posts that reached at least BREAKOUT_TIMES the median of the others, the biggest first.

    >>> breakouts([(24000, "viral"), (90, "a"), (110, "b"), (1100, "bom")])
    ['viral', 'bom']
    """
    found = []
    for index, (impressions, post_id) in enumerate(reach):
        others = [value for position, (value, _) in enumerate(reach) if position != index]
        if others and impressions >= BREAKOUT_TIMES * max(1, median(others)):
            found.append((impressions, post_id))
    return [post_id for _, post_id in sorted(found, reverse=True)]
