"""Refuses a resume that was not really written for its job.

Of the first 28 resumes sent, 246 of 250 bullets were word for word the base resume's: the tailoring only
reordered them. `check_fit` compares a tailored resume with the posting, the base resume and the resumes of the
other jobs, and names everything to fix at once so the agent rewrites instead of guessing.

A bullet is the candidate's work history, so it says what was done with skills the base resume shows. A skill it
does not show may still appear as a stretch: the agent judged, for this job, that real work leads to it, and the
sentence says so ("base direta para Kubernetes") instead of claiming the work. Every skill the base resume does
not show also comes back as a gap, for the candidate to study or to add the real work behind it.
"""

from __future__ import annotations

import difflib
import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass

from resume_content import Resume, TailoringError, visible_text

MIN_POSTING_SKILLS = 3
MIN_POSTING_DUTIES = 2
MIN_REWRITTEN_SHARE = 0.6
LEADING_BULLETS = 3
MIN_SUMMARY_SKILLS = 3
MAX_SHARED_SHARE = 0.5
# Two texts this alike, word by word, are the same text with a synonym swapped.
SAME_TEXT_RATIO = 0.85

# How a sentence says that real work leads to a skill not used yet, compared without accents or case.
BRIDGES = (
    "base para", "base direta para", "caminho para", "em transicao para", "transicao para", "estudando",
    "em estudo", "aprofundando", "mesmos conceitos", "mesmos fundamentos", "aplicavel a", "foundation for",
    "moving to", "moving into", "studying", "learning", "same concepts", "same principles", "applicable to",
)

# Names for the same skill, in Portuguese and English: any of them stands for the others.
SYNONYMS: tuple[frozenset[str], ...] = (
    frozenset({".net", ".net core", "asp.net", "asp.net core"}),
    frozenset({"apis rest", "api rest", "apis restful", "api restful", "rest apis", "rest api", "restful apis"}),
    frozenset({"entity framework core", "ef core", "entity framework"}),
    frozenset({"microservices", "microsservicos"}),
    frozenset({"automated testing", "testes automatizados", "testes unitarios", "unit tests"}),
    frozenset({"authentication", "autenticacao"}),
    frozenset({"clean architecture", "arquitetura limpa"}),
    frozenset({"english", "ingles"}),
    frozenset({"observability", "observabilidade"}),
    frozenset({"integrations", "integracoes", "integracao", "integracao de sistemas"}),
)
# A general skill is shown by any of its tools, but not the other way: JWT work does not show OAuth.
EXAMPLES: dict[str, frozenset[str]] = {
    "sql": frozenset({"sql server", "postgresql", "mysql"}),
    "nosql": frozenset({"redis", "mongodb", "cosmos db"}),
    "authentication": frozenset({"jwt", "oauth"}),
    "observability": frozenset({"application insights"}),
    "ci/cd": frozenset({"github actions"}),
}


@dataclass(frozen=True)
class Posting:
    """What the agent read on the job page, as it wrote it in the tailoring file."""

    title: str
    must_have: tuple[str, ...]
    nice_to_have: tuple[str, ...]
    duties: tuple[str, ...]

    @staticmethod
    def of(data: Mapping[str, object]) -> Posting:
        """Reads the `posting` object of a tailoring file; missing parts read as empty.

        >>> Posting.of({"title": "Dev", "mustHave": ["C#"]}).must_have
        ('C#',)
        """
        return Posting(
            str(data.get("title", "")),
            _texts(data.get("mustHave")),
            _texts(data.get("niceToHave")),
            _texts(data.get("duties")),
        )

    @property
    def skills(self) -> tuple[str, ...]:
        return self.must_have + self.nice_to_have


@dataclass(frozen=True)
class Stretch:
    """A skill not used yet that the agent chose to show for this job, and the real work that leads to it."""

    skill: str
    leads_from: str
    why: str

    @staticmethod
    def all_of(data: object) -> tuple[Stretch, ...]:
        """Reads the `stretch` list of a tailoring file.

        >>> Stretch.all_of([{"skill": "Kubernetes", "from": "Docker", "why": "runs containers"}])[0].leads_from
        'Docker'
        """
        if not isinstance(data, list):
            return ()
        entries = [entry for entry in data if isinstance(entry, Mapping)]
        return tuple(Stretch(*(str(entry.get(key, "")) for key in ("skill", "from", "why"))) for entry in entries)


def _texts(value: object) -> tuple[str, ...]:
    return tuple(str(item) for item in value) if isinstance(value, list) else ()


def plain(text: str) -> str:
    """The text as compared: no markup, accents or case, single spaces.

    >>> plain("**Integrações**  REST")
    'integracoes rest'
    """
    decomposed = unicodedata.normalize("NFKD", visible_text(text).lower())
    return " ".join("".join(mark for mark in decomposed if not unicodedata.combining(mark)).split())


def names_of(skill: str) -> frozenset[str]:
    """Every name that shows a skill in a text.

    >>> "sql server" in names_of("SQL"), sorted(names_of("SQL Server"))
    (True, ['sql server'])
    """
    name = plain(skill)
    synonyms = next((names for names in SYNONYMS if name in names), frozenset({name}))
    tools = [EXAMPLES[synonym] for synonym in synonyms if synonym in EXAMPLES]
    return synonyms.union(*tools)


def mentions(text: str, skill: str) -> bool:
    """Whether the text names the skill, as whole words.

    >>> mentions("APIs em JavaScript", "Java"), mentions("Fiz **APIs RESTful**", "APIs REST")
    (False, True)
    """
    compared = plain(text)
    return any(re.search(rf"(?<![a-z0-9]){re.escape(name)}(?![a-z0-9+#])", compared) for name in names_of(skill))


def alike(first: str, second: str) -> bool:
    """Whether two texts are the same but for a few words.

    >>> alike("Built REST APIs for billing", "Built **REST APIs** for billing")
    True
    """
    return difflib.SequenceMatcher(None, plain(first).split(), plain(second).split()).ratio() >= SAME_TEXT_RATIO


def bullets_of(resume: Resume) -> list[str]:
    """The text of every bullet, jobs first."""
    return [bullet.text for entry in (*resume.experience, *resume.projects) for bullet in entry.bullets]


def _work(base: Resume) -> str:
    """What the base resume tells about work done, in one text."""
    entries = (*base.experience, *base.projects)
    described = [text for entry in entries for text in (entry.heading, entry.description)]
    return " | ".join([base.summary, *base.education, *described, *bullets_of(base)])


def gaps(base: Resume, posting: Posting) -> list[str]:
    """The posting's skills the base resume does not show."""
    evidence = " | ".join([_work(base), *base.tech_stack])
    return [skill for skill in posting.skills if not mentions(evidence, skill)]


def _posting_problems(posting: Posting) -> list[str]:
    if len(posting.skills) >= MIN_POSTING_SKILLS and len(posting.duties) >= MIN_POSTING_DUTIES and posting.title:
        return []
    return [
        f'the "posting" needs its title, at least {MIN_POSTING_SKILLS} skills and {MIN_POSTING_DUTIES} duties, '
        f"received {len(posting.skills)} skills and {len(posting.duties)} duties: open the job page and read it"
    ]


def _summary_problems(base: Resume, tailored: Resume, supported: list[str]) -> list[str]:
    if alike(base.summary, tailored.summary):
        return ["the summary is the base one: write it for this job"]
    named = [skill for skill in supported if mentions(tailored.summary, skill)]
    if len(named) < min(MIN_SUMMARY_SKILLS, len(supported)):
        return [f"the summary names only {named} of the job's must-have skills {supported}"]
    return []


def _rewriting_problems(base: Resume, tailored: Resume) -> list[str]:
    base_bullets = bullets_of(base)
    bullets = bullets_of(tailored)
    copied = [text for text in bullets if any(alike(text, original) for original in base_bullets)]
    problems = []
    if len(copied) > len(bullets) * (1 - MIN_REWRITTEN_SHARE):
        problems.append(f"{len(copied)} of {len(bullets)} bullets copy the base resume; rewrite them for the duties")
    leading = [text for text in bullets[:LEADING_BULLETS] if text in copied]
    problems += [f'a leading bullet copies the base resume: "{visible_text(text)[:60]}..."' for text in leading]
    return problems


def _coverage_problems(tailored: Resume, supported: list[str]) -> list[str]:
    shown = " | ".join([tailored.summary, *bullets_of(tailored)])
    missing = [skill for skill in supported if not mentions(shown, skill)]
    return [f"must-have skills the base resume shows are only in the stack: {missing}"] if missing else []


def bridges(text: str, stretch: Stretch) -> bool:
    """Whether the text ties the skill to the real work that leads to it, without claiming to have done it.

    >>> kubernetes = Stretch("Kubernetes", "Docker", "runs containers")
    >>> bridges("Publiquei com Docker, base direta para Kubernetes", kubernetes), bridges("Usei Kubernetes", kubernetes)
    (True, False)
    """
    return mentions(text, stretch.leads_from) and any(phrase in plain(text) for phrase in BRIDGES)


def _stretch_problems(base: Resume, stretches: tuple[Stretch, ...]) -> list[str]:
    return [
        f'the stretch to "{stretch.skill}" needs a "why" and a "from" the base resume tells work with, '
        f'received from "{stretch.leads_from}"'
        for stretch in stretches
        if not stretch.why or not stretch.leads_from or not mentions(_work(base), stretch.leads_from)
    ]


def _invention_problems(tailored: Resume, missing: list[str], stretches: tuple[Stretch, ...]) -> list[str]:
    chosen = {stretch.skill: stretch for stretch in stretches}
    return [
        f'"{visible_text(text)[:60]}..." claims work with "{skill}", which the base resume does not show: '
        f'tie it to real work as a "stretch", or leave it out'
        for text in (tailored.summary, *bullets_of(tailored))
        for skill in missing
        if mentions(text, skill) and not (skill in chosen and bridges(text, chosen[skill]))
    ]


def _repetition_problems(tailored: Resume, others: Mapping[str, list[str]]) -> list[str]:
    mine = {plain(text) for text in bullets_of(tailored)}
    problems = []
    for job_id, bullets in others.items():
        shared = mine & {plain(text) for text in bullets}
        if len(shared) > len(mine) * MAX_SHARED_SHARE:
            problems.append(f"{len(shared)} of {len(mine)} bullets are the ones already written for {job_id}")
    return problems


def check_fit(
    base: Resume, tailored: Resume, posting: Posting, others: Mapping[str, list[str]],
    stretches: tuple[Stretch, ...] = (),
) -> list[str]:
    """Raises TailoringError listing all that makes the resume generic; returns the job's gaps otherwise.

    `others` holds the bullets of the resumes written for other jobs, by job id, and `stretches` the skills not
    used yet that the agent chose to show for this job.

    >>> check_fit(base, tailored, posting, {})  # doctest: +SKIP
    ['Kubernetes']
    """
    missing = gaps(base, posting)
    # A skill the base only lists in its stack has no work to tell, so it is not demanded outside the stack.
    supported = [skill for skill in posting.must_have if mentions(_work(base), skill)]
    problems = _posting_problems(posting) or [
        *_summary_problems(base, tailored, supported),
        *_rewriting_problems(base, tailored),
        *_coverage_problems(tailored, supported),
        *_stretch_problems(base, stretches),
        *_invention_problems(tailored, missing, stretches),
        *_repetition_problems(tailored, others),
    ]
    if problems:
        raise TailoringError("This resume is not written for this job yet. Fix: " + "; ".join(problems))
    return missing
