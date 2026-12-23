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

import stack_fit
from stack_fit import CANDIDATES, build_table, fit_of, main
from test_market import posting, requirements

OWNED = {"c#", "sql", "docker", "apis rest"}


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(stack_fit))
    return tests


def python_job(number: int, **overrides: Any) -> dict[str, Any]:
    base = {"title": "Desenvolvedor Python", "duplicateKey": f"acme|{number}",
            "requirements": requirements("Python", "SQL", "Docker", "Kafka")}
    return posting(**{**base, **overrides})


class StackFitTests(unittest.TestCase):
    def fit(self, postings: list[dict[str, Any]], jobs: list[dict[str, Any]] | None = None) -> stack_fit.StackFit:
        return fit_of("Python", CANDIDATES["Python"], postings, jobs or [], OWNED)

    def test_separates_what_is_covered_today_from_what_carries_over(self) -> None:
        fit = self.fit([python_job(1)])

        self.assertEqual((fit.jobs, fit.today, round(fit.carried_over, 2)), (1, 0.5, 0.67))

    def test_a_job_that_only_desires_the_language_is_of_another_stack(self) -> None:
        desired = posting(requirements=requirements("C#") + requirements("Python", level="desired"))

        self.assertEqual(self.fit([desired]).jobs, 0)

    def test_counts_the_applications_and_the_answers_of_the_stack(self) -> None:
        jobs = [{**python_job(n), "status": status} for n, status in enumerate(("saved", "applied", "interview"))]

        fit = self.fit([], jobs)

        self.assertEqual((fit.applied, fit.answered), (2, 1))

    def test_ranks_by_carry_over_and_keeps_small_samples_last(self) -> None:
        many = self.fit([python_job(n) for n in range(8)])
        few = fit_of("Go", CANDIDATES["Go"], [posting(title="Go Developer", requirements=requirements("SQL"))], [], OWNED)

        table = build_table([few, many])

        self.assertLess(table.index("| Python |"), table.index("| Go |"))
        self.assertIn("ainda sem conclusão: Go.", table)


class MainTests(unittest.TestCase):
    def run_main(self, postings: str) -> tuple[int, str]:
        with tempfile.TemporaryDirectory() as folder:
            files = {"postings": postings, "owned": '[{"name": "SQL", "key": "sql"}]', "jobs": "[]"}
            argv: list[str] = []
            for name, content in files.items():
                path = Path(folder) / f"{name}.json"
                path.write_text(content, encoding="utf-8")
                argv += [f"--{name}", str(path)]
            output = io.StringIO()
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(io.StringIO()):
                return main(argv), output.getvalue()

    def test_prints_every_candidate_stack(self) -> None:
        code, table = self.run_main(json.dumps([python_job(1)]))

        self.assertEqual((code, all(f"| {name} |" in table for name in CANDIDATES)), (0, True))

    def test_reports_an_input_it_cannot_read(self) -> None:
        self.assertEqual(self.run_main("not json"), (2, ""))


if __name__ == "__main__":
    unittest.main()
