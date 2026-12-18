"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-learning"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from typing import Any

import funnel_stats

TODAY = date(2026, 12, 18)


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(funnel_stats))
    return tests


def job(job_id: str, *changes: tuple[str, str], source: str = "linkedIn", notes: str = "", mode: str = "remote") -> dict[str, Any]:
    return {"id": job_id, "source": source, "workMode": mode, "notes": notes,
            "statusChanges": [{"status": status, "on": day} for status, day in changes]}


APPLIED = ("applied", "2026-12-01")


class ChannelTests(unittest.TestCase):
    def test_reads_the_channel_the_applier_wrote(self) -> None:
        lines = {
            "Candidatura enviada via Easy Apply em 2026-12-09 com a.pdf.": "linkedIn",
            "Candidatura enviada via formulário Gupy (acme.gupy.io) em 2026-12-09 com a.pdf.": "gupy",
            "Candidatura enviada via formulário Greenhouse (boards.greenhouse.io) em 2026-12-09.": "companySite",
            "Candidatura enviada por e-mail para vagas@acme.com em 2026-12-09 com a.pdf.": "email",
        }
        self.assertEqual({note: funnel_stats.channel_of({"notes": note}) for note in lines}, lines)

    def test_falls_back_to_the_source(self) -> None:
        self.assertEqual(funnel_stats.channel_of({"source": "glassdoor"}), "glassdoor")


class ApplicationTests(unittest.TestCase):
    def test_a_job_never_applied_to_is_not_an_application(self) -> None:
        self.assertIsNone(funnel_stats.application_of(job("a", ("saved", "2026-12-01"))))

    def test_counts_the_days_to_the_first_answer_and_the_interview(self) -> None:
        application = funnel_stats.application_of(job("a", APPLIED, ("inReview", "2026-12-04"), ("interview", "2026-12-10")))

        self.assertEqual((application["answeredAfterDays"], application["interview"]), (3, True))

    def test_ignores_an_answer_dated_before_applying(self) -> None:
        application = funnel_stats.application_of(job("a", ("rejected", "2026-11-01"), APPLIED))

        self.assertIsNone(application["answeredAfterDays"])


class SummaryTests(unittest.TestCase):
    def test_summarizes_rates_median_and_the_ones_waiting_too_long(self) -> None:
        applications = [
            {"answeredAfterDays": 2, "interview": True, "appliedOn": date(2026, 12, 1)},
            {"answeredAfterDays": 6, "interview": False, "appliedOn": date(2026, 12, 1)},
            {"answeredAfterDays": None, "interview": False, "appliedOn": date(2026, 12, 1)},
            {"answeredAfterDays": None, "interview": False, "appliedOn": date(2026, 12, 15)},
        ]

        stats = funnel_stats.summarize(applications, TODAY)

        self.assertEqual(
            (stats["applied"], stats["answered"], stats["interviews"], stats["answerRate"], stats["medianDaysToAnswer"], stats["waitingTooLong"]),
            (4, 2, 1, 50.0, 4.0, 1),
        )

    def test_an_empty_group_has_no_rate(self) -> None:
        self.assertEqual(funnel_stats.summarize([], TODAY)["answerRate"], 0.0)


class StatsTests(unittest.TestCase):
    def jobs(self) -> list[dict[str, Any]]:
        email = "Candidatura enviada por e-mail para a@b.com em 2026-12-01."
        answered = [job(f"e{i}", APPLIED, ("inReview", "2026-12-03"), source="other", notes=email) for i in range(4)]
        silent = [job(f"s{i}", APPLIED, source="linkedIn", notes="Candidatura enviada via Easy Apply em 2026-12-01.") for i in range(5)]
        return answered + silent + [job("saved", ("saved", "2026-12-01"))]

    def test_ranks_a_channel_far_from_the_total_only_with_a_big_enough_sample(self) -> None:
        stats = funnel_stats.build_stats(self.jobs(), TODAY, min_sample=5, min_gap=15)

        self.assertEqual(
            ([(s["name"], s["gapPoints"]) for s in stats["signals"] if s["dimension"] == "channel"], stats["total"]["applied"]),
            ([("linkedIn", -44.4)], 9),
        )

    def test_a_small_sample_is_a_number_not_a_signal(self) -> None:
        stats = funnel_stats.build_stats(self.jobs(), TODAY, min_sample=6, min_gap=15)

        self.assertEqual((stats["signals"], stats["byChannel"]["email"]["applied"]), ([], 4))


class CommandLineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.root = Path(self.folder.name)

    def run_main(self, argv: list[str]) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = funnel_stats.main(argv, self.root)
        return code, json.loads(output.getvalue())

    def test_prints_the_stats_of_the_saved_jobs(self) -> None:
        (self.root / "jobs.json").write_text(json.dumps([job("a", APPLIED)]), encoding="utf-8")

        code, stats = self.run_main(["--jobs", "jobs.json", "--today", "2026-12-18"])

        self.assertEqual((code, stats["total"]["applied"]), (0, 1))

    def test_refuses_a_file_outside_the_folder(self) -> None:
        code, answer = self.run_main(["--jobs", "../jobs.json"])

        self.assertEqual((code, "Expected a path inside" in answer["error"]), (2, True))

    def test_reports_an_unreadable_or_misshapen_file(self) -> None:
        (self.root / "bad.json").write_text("{}", encoding="utf-8")
        (self.root / "broken.json").write_text("not json", encoding="utf-8")

        codes = [self.run_main(["--jobs", name])[0] for name in ("bad.json", "broken.json", "missing.json")]

        self.assertEqual(codes, [2, 2, 2])


if __name__ == "__main__":
    unittest.main()
