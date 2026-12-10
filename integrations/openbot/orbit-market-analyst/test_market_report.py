"""Run with: python -m unittest discover -s integrations/openbot/orbit-market-analyst"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
from pathlib import Path
from typing import Any

import market_report
from market_report import Window, build_report, main
from test_market import posting, requirements

WINDOW = Window.ending(market_report.date(2026, 12, 9), 30)
POSTINGS = [
    posting(id="li-1", requirements=requirements("C#", "Docker"), seenOn="2026-12-05", duplicateKey="a|dev",
            salary={"min": 9000, "max": 12000, "currency": "BRL", "period": "month"}),
    posting(id="gh-1", source="companySite", requirements=requirements("C#", "Docker"), seenOn="2026-12-04",
            duplicateKey="a|dev"),
    posting(id="li-2", company="Northwind", country="US", requirements=requirements("C#", "AWS", "English"),
            seenOn="2026-11-20", duplicateKey="n|eng", seniority="senior"),
    posting(id="gupy-3", company="Faro", source="gupy", requirements=requirements("C#"), seenOn="2026-10-20",
            duplicateKey="f|dev"),
    posting(id="li-4", company="Old", requirements=requirements("Java"), seenOn="2026-09-01", duplicateKey="o|dev"),
]


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(market_report))
    return tests


def section(report: str, title: str) -> str:
    """The lines of one report section, from its title to the next one."""
    start = report.index(f"## {title}")
    end = report.find("\n## ", start + 1)
    return report[start:] if end == -1 else report[start:end]


class ReportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.report = build_report(POSTINGS, {"c#"}, WINDOW, 15)

    def test_states_the_period_and_the_sample(self) -> None:
        self.assertTrue(self.report.startswith("# Mercado de vagas: 10/11/2026 a 09/12/2026\n"))
        self.assertIn("2 vagas diferentes (1 no Brasil, 1 no exterior); 1 no período anterior.", self.report)

    def test_ranks_brazil_with_its_trend(self) -> None:
        brazil = section(self.report, "Skills mais pedidas no Brasil")

        self.assertIn("(1 vagas)", brazil)
        self.assertIn("| 1 | C# | 1 | 100% | 1 | 0 p.p. | sim |", brazil)
        self.assertIn("| 2 | Docker | 1 | 100% | 1 | nova | não |", brazil)

    def test_ranks_abroad_without_a_previous_period(self) -> None:
        abroad = section(self.report, "Skills mais pedidas no exterior")

        self.assertIn("| 1 | AWS | 1 | 100% | 1 | — | não |", abroad)

    def test_lists_what_to_study_and_the_pay(self) -> None:
        self.assertIn("| 1 | AWS | 2 | 1 | 1 |", section(self.report, "O que estudar primeiro"))
        pay = section(self.report, "Salários informados")

        self.assertIn("| BRL | mês | Pleno | 1 | 10.500 | 9.000–12.000 |", pay)

    def test_counts_every_site_but_each_company_job_once(self) -> None:
        sources = section(self.report, "Onde as vagas foram encontradas")
        companies = section(self.report, "Empresas com mais vagas")

        self.assertIn("| LinkedIn | 2 |", sources)
        self.assertIn("| Site da empresa | 1 |", sources)
        self.assertIn("| Acme | 1 |", companies)

    def test_says_when_a_region_saw_nothing(self) -> None:
        report = build_report([POSTINGS[0]], set(), WINDOW, 15)

        self.assertIn("Nenhuma vaga no período.", section(report, "Skills mais pedidas no exterior"))

    def test_says_when_nothing_is_missing(self) -> None:
        report = build_report([POSTINGS[0]], {"c#", "docker"}, WINDOW, 15)

        self.assertIn("Você tem todas as skills pedidas no período.", report)

    def test_escapes_a_pipe_in_a_name(self) -> None:
        report = build_report([posting(company="A|B", seenOn="2026-12-01")], set(), WINDOW, 15)

        self.assertIn("| A\\|B | 1 |", report)


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def write(self, name: str, content: Any) -> str:
        path = self.root / name
        path.write_text(json.dumps(content), encoding="utf-8")
        return str(path)

    def run_script(self, *arguments: str) -> tuple[int, str]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(list(arguments))
        return code, output.getvalue()

    def test_prints_the_report_for_the_saved_answers(self) -> None:
        postings = self.write("postings.json", POSTINGS)
        owned = self.write("owned.json", [{"name": "C#", "key": "c#"}])

        code, output = self.run_script("--postings", postings, "--owned", owned, "--today", "2026-12-09")

        self.assertEqual(code, 0)
        self.assertEqual(output, build_report(POSTINGS, {"c#"}, WINDOW, 15))

    def test_fails_with_code_2_on_a_missing_file(self) -> None:
        owned = self.write("owned.json", [])

        code, output = self.run_script("--postings", str(self.root / "none.json"), "--owned", owned)

        self.assertEqual(code, 2)
        self.assertIn("Could not read the input", output)


if __name__ == "__main__":
    unittest.main()
