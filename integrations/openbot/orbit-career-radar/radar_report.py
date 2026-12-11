"""Writes the career radar report in Portuguese.

Usage:
    python radar_report.py [--owned owned-skills.json] [--out report.md]

`--owned` is the saved answer of GET /owned-skills. The report goes to the radar folder and to the screen.
Exit code 2 and {"error": "..."} when there is nothing fetched yet or a file cannot be read.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from radar_files import Count, RadarError, RadarFolder
from radar_stats import RoleStats, new_titles, role_stats, split
from radar_taxonomy import Taxonomy


def read_owned(path: str | None) -> set[str]:
    """The user's skills in lower case; none when no file is given."""
    if path is None:
        return set()
    skills = json.loads(Path(path).expanduser().read_text(encoding="utf-8"))
    return {str(skill["name"]).lower() for skill in skills}


def trend(role: RoleStats) -> str:
    """How the role's share moved, in percentage points."""
    if role.earlier_share is None:
        return "sem histórico"
    points = (role.share - role.earlier_share) * 100
    if abs(points) < 1:
        return "estável"
    return f"{'subiu' if points > 0 else 'caiu'} {abs(points):.0f} p.p."


def roles_table(roles: list[RoleStats]) -> list[str]:
    """Every role, most common first."""
    lines = ["| Cargo | Vagas | % das empresas | Tendência | Remoto aberto ao Brasil | Aderência |",
             "|---|---|---|---|---|---|"]
    for role in roles:
        lines.append(f"| {role.name} | {role.postings} | {role.share:.0%} | {trend(role)} | {role.open_abroad} "
                     f"| {role.fit:.0%}: {role.verdict} |")
    return lines


def role_detail(role: RoleStats) -> list[str]:
    """What one role asks, and what the user is missing for it."""
    has = ", ".join(f"{name} ({share:.0%})" for name, share, owned in role.skills if owned) or "nenhuma"
    lacks = ", ".join(f"{name} ({share:.0%})" for name, share, owned in role.skills if not owned) or "nada"
    return [f"### {role.name}: {role.verdict}", f"- Você tem: {has}", f"- Falta: {lacks}", ""]


def counts_table(counts: list[Count]) -> list[str]:
    """The latest search count of each role and place, against the reading before it."""
    series: dict[tuple[str, str], list[Count]] = {}
    for count in sorted(counts, key=lambda item: item["day"]):
        series.setdefault((count["where"], count["role"]), []).append(count)
    lines = ["| Onde | Cargo | Vagas no último mês | Antes | Lido em |", "|---|---|---|---|---|"]
    for (where, role), readings in sorted(series.items(), key=lambda item: (item[0][0], -item[1][-1]["count"])):
        before = str(readings[-2]["count"]) if len(readings) > 1 else "—"
        lines.append(f"| {where} | {role} | {readings[-1]['count']} | {before} | {readings[-1]['day']} |")
    return lines


def report(folder: RadarFolder, owned: set[str]) -> str:
    """The whole report."""
    months = folder.months()
    if not months:
        raise RadarError(f'Expected fetched months in "{folder.root}": run radar_fetch.py first')
    taxonomy = Taxonomy(folder.extra_roles())
    roles = role_stats(months, taxonomy, owned)
    recent, _ = split(months)
    lines = ["# Radar de carreira", "",
             f"{len(recent)} empresas contratando nos últimos 3 meses, comparadas com os meses anteriores "
             f"({min(months)} a {max(months)}). Fonte: Hacker News \"Who is hiring?\", mercado de fora, "
             "sem filtro de stack. Uma empresa pode abrir mais de um cargo.", "",
             "## Cargos", "", *roles_table(roles), "", "## O que cada cargo pede", ""]
    lines += [line for role in roles if role.fit >= 0.35 or role.share >= 0.1 for line in role_detail(role)]
    titles = new_titles(months, taxonomy)
    lines += ["## Títulos novos fora da lista", "",
              ", ".join(f"{title} ({number})" for title, number in titles) or "Nenhum com 3 ou mais vagas.", ""]
    counts = folder.counts()
    lines += ["## Buscas nos sites de vaga", "",
              *(counts_table(counts) if counts else ["Nenhuma contagem registrada ainda."])]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None, folder: RadarFolder | None = None) -> int:
    """Writes and prints the report; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Write the career radar report.")
    parser.add_argument("--owned", help="The saved GET /owned-skills answer")
    parser.add_argument("--out", default="report.md", help="File name inside the radar folder")
    arguments = parser.parse_args(sys.argv[1:] if argv is None else argv)
    chosen = folder or RadarFolder.from_environment()
    try:
        text = report(chosen, read_owned(arguments.owned))
        (chosen.root / Path(arguments.out).name).write_text(text, encoding="utf-8")
    except (RadarError, OSError, ValueError, KeyError) as error:
        print(json.dumps({"error": f"Could not report: {error}"}, ensure_ascii=False))
        return 2
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
