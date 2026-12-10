"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-followup"""

from __future__ import annotations

import contextlib
import io
import json
import unittest
from datetime import date
from typing import Any

from followup_files import SentEntry
from followup_plan import Rules, build_plan, main
from test_inbox import FollowupFolderOnDisk

TODAY = date(2026, 12, 10)
CONTACT = "Candidatura enviada por e-mail para vagas@acme.com.br em 2026-11-20."


def job(job_id: str, status: str, on: str, notes: str = CONTACT) -> dict[str, Any]:
    """A job as GET /jobs returns it, whose last move was on a day."""
    return {
        "id": job_id, "title": "Dev .NET", "company": "Acme", "notes": notes, "status": status,
        "statusChanges": [{"status": "saved", "on": "2026-10-01"}, {"status": status, "on": on}],
    }


def follow_up(job_id: str, day: str) -> SentEntry:
    """A follow-up sent for a job."""
    return SentEntry(jobId=job_id, kind="followUp", to="vagas@acme.com.br", day=day)


def action(jobs: list[dict[str, Any]], sent: list[SentEntry] | None = None, rules: Rules = Rules()) -> dict[str, Any]:
    """The plan's line of the only job."""
    [line] = build_plan(jobs, sent or [], TODAY, rules)["jobs"]  # type: ignore[arg-type]
    return line


class PlanTests(unittest.TestCase):
    def test_follows_up_a_job_quiet_for_a_week_with_a_contact(self) -> None:
        line = action([job("gh-1", "applied", "2026-12-03")])

        self.assertEqual((line["action"], line["reason"]), ("followUp", "Quiet for 7 days"))
        self.assertEqual(line["contacts"], ["vagas@acme.com.br"])

    def test_waits_for_a_week_after_the_application(self) -> None:
        line = action([job("gh-1", "applied", "2026-12-05")])

        self.assertEqual(line["action"], "wait")
        self.assertEqual(line["reason"], "Quiet for 5 days; follow up from 2026-12-12")

    def test_counts_the_quiet_days_from_the_last_follow_up(self) -> None:
        line = action([job("gh-1", "applied", "2026-11-20")], [follow_up("gh-1", "2026-12-08")])

        self.assertEqual((line["action"], line["quietDays"], line["followUps"]), ("wait", 2, 1))

    def test_counts_the_quiet_days_from_the_last_follow_up_note(self) -> None:
        notes = f"{CONTACT}\nAcompanhamento 2026-12-06: a empresa confirmou que recebeu."

        line = action([job("gh-1", "applied", "2026-11-20", notes=notes)])

        self.assertEqual((line["action"], line["quietDays"]), ("wait", 4))

    def test_asks_for_a_contact_when_the_notes_have_none(self) -> None:
        line = action([job("li-2", "applied", "2026-12-01", notes="Candidatura via Easy Apply.")])

        self.assertEqual(line["action"], "noContact")

    def test_lets_go_of_a_job_without_news_once_nothing_is_left_to_try(self) -> None:
        sent = [follow_up("gh-1", "2026-11-10"), follow_up("gh-1", "2026-11-20")]

        line = action([job("gh-1", "applied", "2026-11-01")], sent)

        self.assertEqual((line["action"], line["reason"]), ("stale", "No news for 39 days since it was applied"))

    def test_lets_go_of_a_job_without_contact_after_the_stale_period(self) -> None:
        line = action([job("li-2", "inReview", "2026-11-01", notes="")])

        self.assertEqual(line["action"], "stale")

    def test_never_gives_up_on_an_interview(self) -> None:
        sent = [follow_up("gh-1", "2026-11-10"), follow_up("gh-1", "2026-11-20")]

        line = action([job("gh-1", "interview", "2026-10-20")], sent)

        self.assertEqual((line["action"], line["reason"]), ("wait", "Followed up 2 times already"))

    def test_leaves_an_offer_to_the_user(self) -> None:
        self.assertEqual(action([job("gh-1", "offer", "2026-11-01")])["action"], "wait")

    def test_follows_the_rules_given(self) -> None:
        line = action([job("gh-1", "applied", "2026-12-07")], rules=Rules(follow_up_after=3))

        self.assertEqual(line["action"], "followUp")

    def test_lists_only_jobs_still_waiting_and_puts_actions_first(self) -> None:
        jobs = [
            job("wait", "applied", "2026-12-09"), job("saved", "saved", "2026-11-01"),
            job("old", "applied", "2026-11-25"), job("older", "inReview", "2026-11-15"),
            job("gone", "rejected", "2026-11-01"),
        ]

        plan = build_plan(jobs, [], TODAY, Rules())  # type: ignore[arg-type]

        self.assertEqual([line["id"] for line in plan["jobs"]], ["older", "old", "wait"])  # type: ignore[index]


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = FollowupFolderOnDisk()
        self.addCleanup(self.disk.close)

    def plan(self, *argv: str) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(list(argv), self.disk.folder)
        return code, json.loads(output.getvalue())

    def test_plans_from_the_saved_jobs_and_the_sent_log(self) -> None:
        self.disk.write("jobs.json", json.dumps([job("gh-1", "applied", "2026-11-20")]))
        self.disk.write("sent-log.jsonl", json.dumps(follow_up("gh-1", "2026-12-09")) + "\n")

        code, result = self.plan("--jobs", "jobs.json", "--today", "2026-12-10")

        self.assertEqual(code, 0)
        self.assertEqual(result["today"], "2026-12-10")
        self.assertEqual((result["jobs"][0]["action"], result["jobs"][0]["followUps"]), ("wait", 1))

    def test_reports_a_job_without_history(self) -> None:
        broken = job("gh-1", "applied", "2026-11-20")
        broken["statusChanges"] = []
        self.disk.write("jobs.json", json.dumps([broken]))

        code, result = self.plan("--jobs", "jobs.json")

        self.assertEqual(code, 2)
        self.assertTrue(result["error"].startswith("Could not plan: IndexError"))


if __name__ == "__main__":
    unittest.main()
