"""Writes the market report: what the jobs Orbit recorded ask for, in Brazil and abroad.

Usage:
    python market_report.py --postings postings.json --owned owned-skills.json [--days 30] [--top 15] \
        > ~/OpenBot/Shared/market/report-2026-12-09.md

`postings.json` is the saved answer of `GET /job-postings?since=<first day of the previous period>`, and
`owned-skills.json` the answer of `GET /owned-skills`. The report compares the last `--days` days with the
same number of days before them. It prints Markdown in UTF-8; exit code 2 means an input could not be read.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from market import (
    PayBand,
    Posting,
    SkillDemand,
    in_period,
    in_region,
    merge_duplicates,
    pairs,
    pay_bands,
    priorities,
    ranking,
    share_change,
    skill_key,
)

PERIODS = {"hour": "hora", "month": "mês", "year": "ano"}
SENIORITIES = {
    "intern": "Estágio", "junior": "Júnior", "mid": "Pleno", "senior": "Sênior", "lead": "Liderança",
    "unspecified": "Não informada",
}
SOURCES = {
    "linkedIn": "LinkedIn", "gupy": "Gupy", "indeed": "Indeed", "glassdoor": "Glassdoor",
    "referral": "Indicação", "companySite": "Site da empresa", "other": "Outros",
}
REGIONS = (("brazil", "no Brasil"), ("abroad", "no exterior"))


@dataclass(frozen=True)
class Window:
    """The period the report looks at and the one just before it, as yyyy-MM-dd days."""

    first: str
    last: str
    previous_first: str
    previous_last: str

    @classmethod
    def ending(cls, today: date, days: int) -> Window:
        """The last `days` days up to today, and the same number of days before them.

        >>> Window.ending(date(2026, 12, 9), 30)
        Window(first='2026-11-10', last='2026-12-09', previous_first='2026-10-11', previous_last='2026-11-09')
        """
        first = today - timedelta(days=days - 1)
        previous_last = first - timedelta(days=1)
        previous_first = previous_last - timedelta(days=days - 1)
        return cls(first.isoformat(), today.isoformat(), previous_first.isoformat(), previous_last.isoformat())


def day_label(day: str) -> str:
    """A day as Brazilians write it.

    >>> day_label("2026-12-09")
    '09/12/2026'
    """
    year, month, number = day.split("-")
    return f"{number}/{month}/{year}"


def amount(value: int) -> str:
    """A whole amount with dots between thousands.

    >>> amount(150000)
    '150.000'
    """
    return f"{value:,}".replace(",", ".")


def cell(text: str) -> str:
    """Text that cannot break a Markdown table."""
    return text.replace("|", "\\|").replace("\n", " ")


def trend(key: str, now: list[SkillDemand], now_total: int, before: list[SkillDemand], before_total: int) -> str:
    """The change in the share of postings asking for a skill, in percentage points.

    >>> trend("c#", [SkillDemand("c#", "C#", 1, 0, False)], 2, [SkillDemand("c#", "C#", 1, 0, False)], 4)
    '+25 p.p.'
    """
    change = share_change(key, now, now_total, before, before_total)
    if change is None:
        return "—"
    if not any(skill.key == key for skill in before):
        return "nova"
    points = round(change * 100)
    return f"{points:+d} p.p." if points else "0 p.p."


def table(header: list[str], rows: list[list[str]]) -> list[str]:
    """A Markdown table.

    >>> table(["Skill", "Vagas"], [["C#", "3"]])
    ['| Skill | Vagas |', '|---|---|', '| C# | 3 |']
    """
    lines = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    return lines + ["| " + " | ".join(cell(value) for value in row) + " |" for row in rows]


def region_section(label: str, now: list[Posting], before: list[Posting], owned: set[str], top: int) -> list[str]:
    """The skill ranking of one region, with the trend against the previous period."""
    lines = [f"## Skills mais pedidas {label} ({len(now)} vagas)", ""]
    if not now:
        return lines + ["Nenhuma vaga no período.", ""]
    skills, previous = ranking(now, owned), ranking(before, owned)
    rows = [
        [str(place), skill.name, str(skill.jobs), f"{round(100 * skill.jobs / len(now))}%", str(skill.required_in),
         trend(skill.key, skills, len(now), previous, len(before)), "sim" if skill.owned else "não"]
        for place, skill in enumerate(skills[:top], start=1)
    ]
    header = ["#", "Skill", "Vagas", "% das vagas", "Obrigatória em", "Tendência", "Você tem"]
    return lines + table(header, rows) + [""]


def priorities_section(now: list[Posting], owned: set[str], top: int) -> list[str]:
    """The skills the user lacks, heaviest first, across both regions."""
    lines = ["## O que estudar primeiro", "", "Peso: 2 por vaga que exige a skill e 1 por vaga que a deseja.", ""]
    missing = priorities(ranking(now, owned))[:top]
    if not missing:
        return lines + ["Você tem todas as skills pedidas no período.", ""]
    rows = [[str(place), skill.name, str(skill.weight), str(skill.jobs), str(skill.required_in)]
            for place, skill in enumerate(missing, start=1)]
    return lines + table(["#", "Skill", "Peso", "Vagas", "Obrigatória em"], rows) + [""]


def pairs_section(now: list[Posting], top: int) -> list[str]:
    """The skills that most often come together in one posting."""
    found = pairs(now)[:top]
    if not found:
        return []
    rows = [[f"{first} + {second}", str(count)] for first, second, count in found]
    return ["## Skills que andam juntas", ""] + table(["Par", "Vagas"], rows) + [""]


def pay_section(now: list[Posting]) -> list[str]:
    """The pay the postings state, by currency, period and seniority."""
    bands = pay_bands(now)
    if not bands:
        return []
    rows = [_pay_row(band) for band in bands]
    header = ["Moeda", "Período", "Senioridade", "Vagas", "Mediana", "Faixa"]
    return ["## Salários informados", ""] + table(header, rows) + [""]


def _pay_row(band: PayBand) -> list[str]:
    return [
        band.currency, PERIODS.get(band.period, band.period), SENIORITIES.get(band.seniority, band.seniority),
        str(band.count), amount(band.median), f"{amount(band.lowest)}–{amount(band.highest)}",
    ]


def counts_section(title: str, header: list[str], counted: Counter[str], top: int) -> list[str]:
    """A two-column table of the most frequent values."""
    if not counted:
        return []
    rows = [[name, str(count)] for name, count in sorted(counted.items(), key=lambda item: (-item[1], item[0]))[:top]]
    return [f"## {title}", ""] + table(header, rows) + [""]


def build_report(postings: list[Posting], owned: set[str], window: Window, top: int) -> str:
    """The whole report as Markdown."""
    seen_now = in_period(postings, window.first, window.last)
    now = merge_duplicates(seen_now)
    before = merge_duplicates(in_period(postings, window.previous_first, window.previous_last))
    lines = [
        f"# Mercado de vagas: {day_label(window.first)} a {day_label(window.last)}", "",
        f"{len(now)} vagas diferentes ({len(in_region(now, 'brazil'))} no Brasil, "
        f"{len(in_region(now, 'abroad'))} no exterior); {len(before)} no período anterior. "
        "Uma vaga publicada em mais de um site conta uma vez.", "",
    ]
    for region, label in REGIONS:
        lines += region_section(label, in_region(now, region), in_region(before, region), owned, top)
    lines += priorities_section(now, owned, top) + pairs_section(now, 10) + pay_section(now)
    sources = Counter(SOURCES.get(posting["source"], posting["source"]) for posting in seen_now)
    lines += counts_section("Onde as vagas foram encontradas", ["Fonte", "Vagas"], sources, 10)
    lines += counts_section("Empresas com mais vagas", ["Empresa", "Vagas"], Counter(p["company"] for p in now), 10)
    return "\n".join(lines).rstrip() + "\n"


def read_json(path: str) -> Any:
    return json.loads(Path(path).expanduser().read_text(encoding="utf-8"))


def parse_arguments(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Write the market report from the postings Orbit recorded.")
    parser.add_argument("--postings", required=True, help="Saved answer of GET /job-postings")
    parser.add_argument("--owned", required=True, help="Saved answer of GET /owned-skills")
    parser.add_argument("--days", type=int, default=30, help="Days in the period (default 30)")
    parser.add_argument("--top", type=int, default=15, help="Skills per ranking (default 15)")
    parser.add_argument("--today", help="The last day of the period, as yyyy-MM-dd (default: today)")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Prints the report; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(argv)
    try:
        postings = read_json(arguments.postings)
        owned = {skill_key(skill["name"]) for skill in read_json(arguments.owned)}
        today = date.fromisoformat(arguments.today) if arguments.today else date.today()
        window = Window.ending(today, max(arguments.days, 1))
        report = build_report(postings, owned, window, max(arguments.top, 1))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print(f"Could not read the input: {error}")
        return 2
    print(report, end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
