"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier"""

from __future__ import annotations

import contextlib
import datetime
import doctest
import io
import json
import os
import pathlib
import tempfile
import unittest

import apply_queue

TODAY = datetime.date(2026, 12, 23)


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(apply_queue))
    return tests


def saved(job_id: str, notes: str = "", status: str = "saved") -> dict[str, str]:
    return {"id": job_id, "company": "Acme", "status": status, "notes": notes}


class QueueTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = pathlib.Path(folder.name)

    def with_resume(self, *job_ids: str, posting: dict | None = None) -> None:
        for folder in ("tailored", "out"):
            (self.folder / folder).mkdir(exist_ok=True)
        for job_id in job_ids:
            content = {"jobId": job_id, "posting": {"title": "Dev"} if posting is None else posting}
            (self.folder / "tailored" / f"{job_id}.json").write_text(json.dumps(content), encoding="utf-8")
            (self.folder / "out" / f"User - Acme - {job_id}.pdf").write_bytes(b"%PDF")

    def queue(self, jobs: list, failures: list | None = None) -> dict:
        return apply_queue.build_queue(jobs, failures or [], self.folder / "out", TODAY)

    def test_a_resume_from_before_the_posting_check_has_to_be_written_again(self) -> None:
        self.with_resume("li-1", posting={})

        self.assertEqual([entry["id"] for entry in self.queue([saved("li-1")])["needsResume"]], ["li-1"])

    def test_a_pdf_older_than_its_tailoring_has_to_be_built_again(self) -> None:
        self.with_resume("li-1")
        os.utime(self.folder / "out" / "User - Acme - li-1.pdf", (0, 0))

        self.assertEqual([entry["id"] for entry in self.queue([saved("li-1")])["needsResume"]], ["li-1"])

    def test_splits_ready_from_the_jobs_that_need_a_resume(self) -> None:
        self.with_resume("li-1")

        queue = self.queue([saved("li-1"), saved("li-2"), saved("li-3", status="applied")])

        self.assertEqual([entry["id"] for entry in queue["ready"]], ["li-1"])
        self.assertEqual([entry["id"] for entry in queue["needsResume"]], ["li-2"])

    def test_orders_ready_jobs_fresh_first_then_by_match(self) -> None:
        self.with_resume("li-1", "li-2", "li-3")
        jobs = [saved("li-1", "Match: 2/2 (100%)"), saved("li-2", "Match: 1/2 (50%)"), saved("li-3", "(90%)")]
        failures = [{"job": "li-1", "on": "2026-12-20", "cause": "timeout"}]

        queue = self.queue(jobs, failures)

        self.assertEqual([entry["id"] for entry in queue["ready"]], ["li-3", "li-2", "li-1"])

    def test_parks_hybrid_jobs_away_from_the_places_the_user_can_go_to(self) -> None:
        places = {"far": "Local: Barueri, SP", "near": "Location: Jundiaí, SP", "unknown": "Sem local"}
        jobs = [{**saved(name, place), "workMode": "hybrid"} for name, place in places.items()]

        queue = apply_queue.build_queue(jobs, [], self.folder / "out", TODAY, ["jundiai"])

        self.assertEqual([entry["id"] for entry in queue["needsResume"]], ["near"])
        self.assertEqual(
            {entry["id"]: entry["reason"] for entry in queue["parked"]},
            {"far": "hybrid, far from the user", "unknown": "hybrid, its place is not in the notes"},
        )

    def test_reads_the_near_places_from_the_preferences(self) -> None:
        path = self.folder / "preferences.json"
        path.write_text(json.dumps({"funnel": {"nearPlaces": ["Campinas"]}}), encoding="utf-8")

        self.assertEqual(apply_queue.read_near_places(path), ["Campinas"])

    def test_orders_by_the_chance_the_analysis_gives_not_by_the_skills_matched(self) -> None:
        self.with_resume("li-1", "li-2")
        long_shot = saved("li-1", "Análise: chance baixa (30%). Lidera três times.\nMatch: 5/5 (100%).")
        likely = saved("li-2", "Análise: chance alta (80%). Sênior só no título.\nMatch: 3/5 (60%).")

        queue = self.queue([long_shot, likely])

        self.assertEqual([entry["match"] for entry in queue["ready"]], [80, 30])

    def test_puts_companies_not_applied_to_yet_first(self) -> None:
        self.with_resume("li-1", "li-2")
        again = {**saved("li-1", "(100%)"), "company": "BTG"}
        fresh = {**saved("li-2", "(60%)"), "company": "Globex"}

        queue = self.queue([again, fresh, {**saved("li-3", status="applied"), "company": "BTG"}])

        self.assertEqual([entry["id"] for entry in queue["ready"]], ["li-2", "li-1"])

    def test_parks_closed_and_user_only_jobs_from_their_notes(self) -> None:
        jobs = [
            saved("li-1", "Verificado em 2026-12-22: N\u00e3o aceita candidaturas agora"),
            saved("li-2", "Tentativa falhou em 2026-12-22: o site exige criar conta"),
        ]

        reasons = [entry["reason"] for entry in self.queue(jobs)["parked"]]

        self.assertEqual(reasons, ["closed", "needs the user"])

    def test_the_kind_of_a_recorded_failure_parks_without_keywords(self) -> None:
        failures = [{"job": "li-1", "on": "2026-12-20", "cause": "x", "kind": "user"}]

        queue = self.queue([saved("li-1")], failures)

        self.assertEqual(queue["parked"][0]["reason"], "needs the user")

    def test_parks_after_failing_on_two_days_and_waits_after_failing_today(self) -> None:
        failures = [
            {"job": "li-1", "on": "2026-12-20", "cause": "error"},
            {"job": "li-1", "on": "2026-12-21", "cause": "error"},
            {"job": "li-2", "on": "2026-12-23", "cause": "error"},
        ]

        queue = self.queue([saved("li-1"), saved("li-2")], failures)

        reasons = [entry["reason"] for entry in queue["parked"]]
        self.assertEqual(reasons, ["failed on 2 days", "already tried today"])


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = pathlib.Path(folder.name)
        self.jobs = self.folder / "jobs.json"
        self.failures = self.folder / "failures.jsonl"

    def run_main(self, *arguments: str, exit_code: int = 0) -> str:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(apply_queue.main(list(arguments), self.folder, self.folder / "resume"), exit_code)
        return output.getvalue()

    def listing(self) -> str:
        paths = ["--jobs", str(self.jobs), "--failures", str(self.failures), "--resumes", "out"]
        return self.run_main("list", *paths, "--today", "2026-12-23")

    def test_a_recorded_failure_parks_the_job_in_the_next_list(self) -> None:
        self.jobs.write_text(json.dumps([saved("li-1")]), encoding="utf-8")
        self.run_main(
            "fail", "li-1", "--failures", str(self.failures), "--channel", "gupy",
            "--kind", "closed", "--cause", "404", "--tried", "reload", "--today", "2026-12-23",
        )

        self.assertEqual(json.loads(self.listing())["parked"][0]["reason"], "closed")

    def test_parks_a_far_hybrid_job_with_the_places_of_the_preferences(self) -> None:
        job = {**saved("li-1", "Location: Recife, PE"), "workMode": "hybrid"}
        self.jobs.write_text(json.dumps([job]), encoding="utf-8")
        preferences = {"funnel": {"nearPlaces": ["Campinas"]}}
        (self.folder / "preferences.json").write_text(json.dumps(preferences), encoding="utf-8")

        printed = self.run_main(
            "list", "--jobs", "jobs.json", "--failures", "failures.jsonl", "--resumes", "out",
            "--preferences", "preferences.json",
        )

        self.assertEqual(json.loads(printed)["parked"][0]["reason"], "hybrid, far from the user")

    def test_refuses_a_path_outside_the_folders(self) -> None:
        self.jobs.write_text("[]", encoding="utf-8")
        inside = {"--jobs": "jobs.json", "--failures": "failures.jsonl", "--resumes": "out"}

        for option in (*inside, "--preferences"):
            with self.subTest(option=option):
                paths = [part for pair in {**inside, option: "../outside"}.items() for part in pair]
                self.assertIn("Expected a path inside", json.loads(self.run_main("list", *paths, exit_code=2))["error"])

    def test_records_no_failure_outside_the_folder(self) -> None:
        self.run_main(
            "fail", "li-1", "--failures", "../outside.jsonl", "--channel", "gupy",
            "--kind", "error", "--cause", "x", "--tried", "y", exit_code=2,
        )

        self.assertFalse((self.folder.parent / "outside.jsonl").exists())

    def test_refuses_a_jobs_file_that_is_not_the_list(self) -> None:
        self.jobs.write_text(json.dumps({"detail": "unauthorized"}), encoding="utf-8")

        with self.assertRaisesRegex(ValueError, "expected the list"):
            self.listing()


if __name__ == "__main__":
    unittest.main()
