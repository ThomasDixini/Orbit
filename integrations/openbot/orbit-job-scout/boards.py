"""Turns the answers of public job APIs into one shape the job scout maps.

Each reader takes the JSON one board answered and returns `Candidate`s. Nothing here touches the network,
so the readers are tested with saved answers.
"""

from __future__ import annotations

import html
import re
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from html.parser import HTMLParser
from typing import Any, Callable

MAX_DESCRIPTION = 8000
MAX_SALARY = 100_000_000
SAFE_ID = re.compile(r"[A-Za-z0-9-]{1,60}")
CURRENCY = re.compile(r"[A-Z]{3}")
WORKPLACE_TYPES = {"remote": "remote", "hybrid": "hybrid", "onsite": "onSite", "on-site": "onSite"}
PAY_PERIODS = (("hour", "hour"), ("month", "month"), ("year", "year"))
BLOCK_TAGS = {"p", "div", "br", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section"}


@dataclass(frozen=True)
class Candidate:
    """A posting found on a board, before the agent maps its requirements."""

    id: str
    source: str
    board: str
    title: str
    company: str
    url: str
    location: str
    work_mode: str | None
    posted_on: str | None
    country: str | None
    language: str | None
    salary: dict[str, Any] | None
    description: str

    def to_json(self) -> dict[str, Any]:
        """The candidate with the camelCase names Orbit uses.

        >>> sorted(Candidate("gh-1", "companySite", "greenhouse:acme", "Dev", "Acme", "https://a.test",
        ...     "Remote", "remote", None, None, None, None, "").to_json())[:3]
        ['board', 'company', 'country']
        """
        return {
            "id": self.id, "source": self.source, "board": self.board, "title": self.title,
            "company": self.company, "url": self.url, "location": self.location,
            "workMode": self.work_mode, "postedOn": self.posted_on, "country": self.country,
            "language": self.language, "salary": self.salary, "description": self.description,
        }


class _TextCollector(HTMLParser):
    """Keeps the text of an HTML fragment, with a line break per block and a dash per list item."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "li":
            self.parts.append("\n- ")
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in BLOCK_TAGS or tag == "li":
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def html_to_text(markup: str) -> str:
    """The readable text of an HTML fragment, one block per line, cut at MAX_DESCRIPTION characters.

    >>> html_to_text("<p>We use <b>C#</b>.</p><ul><li>Azure</li></ul>")
    'We use C#.\\n- Azure'
    """
    collector = _TextCollector()
    collector.feed(markup)
    collector.close()
    lines = (re.sub(r"[ \t ]+", " ", line).strip() for line in "".join(collector.parts).splitlines())
    return "\n".join(line for line in lines if line and line != "-")[:MAX_DESCRIPTION]


def fold(text: str) -> str:
    """Lower case without accents, so "Híbrido" and "hibrido" compare equal.

    >>> fold("Híbrido São Paulo")
    'hibrido sao paulo'
    """
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).lower()


def work_mode_from_text(location: str) -> str | None:
    """The work mode a location line states, or None when it does not say.

    >>> work_mode_from_text("Remote, Brazil"), work_mode_from_text("São Paulo")
    ('remote', None)
    """
    folded = fold(location)
    if re.search(r"\b(hybrid|hibrido)\b", folded):
        return "hybrid"
    if re.search(r"\b(remote|remoto|anywhere)\b", folded):
        return "remote"
    return None


def work_mode_from_type(workplace_type: object) -> str | None:
    """Orbit's work mode for a board's workplace type such as "OnSite" or "on-site".

    >>> work_mode_from_type("OnSite"), work_mode_from_type("unspecified")
    ('onSite', None)
    """
    return WORKPLACE_TYPES.get(str(workplace_type or "").lower())


def day_of(stamp: object) -> str | None:
    """The yyyy-MM-dd day of an ISO time stamp, in the zone it was written in.

    >>> day_of("2026-12-08T19:03:42-05:00"), day_of("not a date")
    ('2026-12-08', None)
    """
    if not isinstance(stamp, str) or not stamp:
        return None
    try:
        return datetime.fromisoformat(stamp.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return None


def day_of_millis(millis: object) -> str | None:
    """The UTC day of a time stamp in milliseconds since 1970, as Lever writes it.

    >>> day_of_millis(1788199939703)
    '2026-08-31'
    """
    if isinstance(millis, bool) or not isinstance(millis, (int, float)):
        return None
    return datetime.fromtimestamp(millis / 1000, tz=timezone.utc).date().isoformat()


def salary(minimum: object, maximum: object, currency: object, interval: object) -> dict[str, Any] | None:
    """Orbit's salary body for a stated pay range, or None when the range is incomplete or odd.

    One missing end takes the other's value.
    >>> salary(150000, 250000, "eur", "1 YEAR")
    {'min': 150000, 'max': 250000, 'currency': 'EUR', 'period': 'year'}
    """
    period = next((name for key, name in PAY_PERIODS if key in str(interval or "").lower()), None)
    low, high = _amount(minimum), _amount(maximum)
    low, high = low or high, high or low
    code = str(currency or "").strip().upper()
    if period is None or not CURRENCY.fullmatch(code) or low is None or high is None or low > high:
        return None
    return {"min": low, "max": high, "currency": code, "period": period}


def _amount(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    rounded = round(value)
    return rounded if 1 <= rounded <= MAX_SALARY else None


def _safe_id(prefix: str, raw: object) -> str | None:
    text = str(raw)
    return f"{prefix}-{text}" if SAFE_ID.fullmatch(text) else None


def _language(code: object) -> str | None:
    text = str(code or "").strip().lower()[:2]
    return text if re.fullmatch(r"[a-z]{2}", text) else None


def _clip(text: str) -> str:
    return text.strip()[:MAX_DESCRIPTION]


def _readable(jobs: object, read: Callable[[dict[str, Any]], Candidate | None]) -> list[Candidate]:
    """Reads every job of a list, leaving out the ones without a usable id."""
    if not isinstance(jobs, list):
        raise ValueError("Expected a list of jobs in the answer")
    candidates = (read(job) for job in jobs if isinstance(job, dict))
    return [candidate for candidate in candidates if candidate is not None]


def read_greenhouse(slug: str, company: str | None, answer: Any) -> list[Candidate]:
    """The jobs of a Greenhouse board, from `boards-api.greenhouse.io/v1/boards/<slug>/jobs?content=true`.

    >>> read_greenhouse("acme", None, {"jobs": [{"id": 7, "title": "Dev", "company_name": "Acme"}]})[0].id
    'gh-7'
    """
    return _readable(answer.get("jobs"), lambda job: _greenhouse_job(slug, company, job))


def _greenhouse_job(slug: str, company: str | None, job: dict[str, Any]) -> Candidate | None:
    job_id = _safe_id("gh", job.get("id"))
    if job_id is None:
        return None
    location = str((job.get("location") or {}).get("name") or "")
    return Candidate(
        id=job_id, source="companySite", board=f"greenhouse:{slug}", title=str(job.get("title") or "").strip(),
        company=company or str(job.get("company_name") or slug), url=str(job.get("absolute_url") or ""),
        location=location, work_mode=work_mode_from_text(location),
        posted_on=day_of(job.get("first_published") or job.get("updated_at")), country=None,
        language=_language(job.get("language")), salary=None,
        description=html_to_text(html.unescape(str(job.get("content") or ""))),
    )


def read_lever(slug: str, company: str | None, answer: Any) -> list[Candidate]:
    """The jobs of a Lever board, from `api.lever.co/v0/postings/<slug>?mode=json`.

    >>> read_lever("acme", "Acme", [{"id": "a-1", "text": "Dev", "workplaceType": "remote"}])[0].work_mode
    'remote'
    """
    return _readable(answer, lambda job: _lever_job(slug, company, job))


def _lever_job(slug: str, company: str | None, job: dict[str, Any]) -> Candidate | None:
    job_id = _safe_id("lv", job.get("id"))
    if job_id is None:
        return None
    location = str((job.get("categories") or {}).get("location") or "")
    pay = job.get("salaryRange") or {}
    return Candidate(
        id=job_id, source="companySite", board=f"lever:{slug}", title=str(job.get("text") or "").strip(),
        company=company or slug, url=str(job.get("hostedUrl") or ""), location=location,
        work_mode=work_mode_from_type(job.get("workplaceType")) or work_mode_from_text(location),
        posted_on=day_of_millis(job.get("createdAt")), country=_country(job.get("country")), language=None,
        salary=salary(pay.get("min"), pay.get("max"), pay.get("currency"), pay.get("interval")),
        description=_lever_text(job),
    )


def _lever_text(job: dict[str, Any]) -> str:
    """Lever splits a posting into an opening, titled lists and a closing; this joins them."""
    parts = [str(job.get("descriptionPlain") or "")]
    for item in job.get("lists") or []:
        parts.append(f"{item.get('text', '')}\n{html_to_text(str(item.get('content') or ''))}")
    parts.append(str(job.get("additionalPlain") or ""))
    return _clip("\n".join(part.strip() for part in parts if part.strip()))


def _country(code: object) -> str | None:
    text = str(code or "").strip().upper()
    return text if re.fullmatch(r"[A-Z]{2}", text) else None


def read_ashby(slug: str, company: str | None, answer: Any) -> list[Candidate]:
    """The jobs of an Ashby board, from `api.ashbyhq.com/posting-api/job-board/<slug>?includeCompensation=true`.

    >>> read_ashby("acme", None, {"jobs": [{"id": "u-1", "title": "Dev", "isRemote": True}]})[0].work_mode
    'remote'
    """
    return _readable(answer.get("jobs"), lambda job: _ashby_job(slug, company, job))


def _ashby_job(slug: str, company: str | None, job: dict[str, Any]) -> Candidate | None:
    job_id = _safe_id("ab", job.get("id"))
    if job_id is None:
        return None
    location = str(job.get("location") or "")
    remote = "remote" if job.get("isRemote") else None
    return Candidate(
        id=job_id, source="companySite", board=f"ashby:{slug}", title=str(job.get("title") or "").strip(),
        company=company or slug, url=str(job.get("jobUrl") or ""), location=location,
        work_mode=work_mode_from_type(job.get("workplaceType")) or remote or work_mode_from_text(location),
        posted_on=day_of(job.get("publishedAt")), country=None, language=None, salary=_ashby_salary(job),
        description=_clip(str(job.get("descriptionPlain") or "")),
    )


def _ashby_salary(job: dict[str, Any]) -> dict[str, Any] | None:
    components = (job.get("compensation") or {}).get("summaryComponents") or []
    pay = next((part for part in components if part.get("compensationType") == "Salary"), None)
    if pay is None:
        return None
    return salary(pay.get("minValue"), pay.get("maxValue"), pay.get("currencyCode"), pay.get("interval"))


def read_remotive(search: str, company: str | None, answer: Any) -> list[Candidate]:
    """The remote jobs Remotive found for a search, from `remotive.com/api/remote-jobs?search=<search>`.

    >>> read_remotive(".net", None, {"jobs": [{"id": 9, "title": "Dev", "company_name": "Acme"}]})[0].source
    'other'
    """
    return _readable(answer.get("jobs"), lambda job: _remotive_job(search, job))


def _remotive_job(search: str, job: dict[str, Any]) -> Candidate | None:
    job_id = _safe_id("rm", job.get("id"))
    if job_id is None:
        return None
    pay = str(job.get("salary") or "").strip()
    text = html_to_text(str(job.get("description") or ""))
    return Candidate(
        id=job_id, source="other", board=f"remotive:{search}", title=str(job.get("title") or "").strip(),
        company=str(job.get("company_name") or ""), url=str(job.get("url") or ""),
        location=str(job.get("candidate_required_location") or ""), work_mode="remote",
        posted_on=day_of(job.get("publication_date")), country=None, language=None, salary=None,
        description=_clip(f"Salary: {pay}\n{text}" if pay else text),
    )
