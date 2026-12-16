"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-referral"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import referral_log
from referral_log import LOG, SearchFolder, main

BRASILIA = timezone(timedelta(hours=-3))
NOW = datetime(2026, 12, 16, 10, 0, tzinfo=BRASILIA)
ANA = "https://www.linkedin.com/in/ana-lima/"
ANA_SHARED = "https://br.linkedin.com/in/Ana-Lima?originalSubdomain=br"
RUI = "https://www.linkedin.com/in/rui-souza/"
ASK_ANA = "Oi Ana, vi a vaga de Backend .NET na Acme e me candidatei. Você indicaria meu perfil ao time?"
ASK_RUI = "Rui, trabalho com C# e SQL Server há 4 anos. Topa me contar como é o time de pagamentos da Globex?"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(referral_log))
    return tests


class SearchFolderOnDisk:
    """A temporary job-search folder where the script runs, with texts and preferences written on demand."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.folder = SearchFolder(root)

    def write_text(self, name: str, text: str) -> str:
        (self.root / name).write_text(text, encoding="utf-8")
        return name

    def write_limits(self, invites: int, messages: int) -> None:
        referral = {"dailyInvites": invites, "dailyMessages": messages}
        (self.root / "preferences.json").write_text(json.dumps({"referral": referral}), encoding="utf-8")

    def run(self, *arguments: str, now: datetime = NOW) -> tuple[int, dict[str, Any]]:
        printed = io.StringIO()
        with contextlib.redirect_stdout(printed):
            exit_code = main(list(arguments), self.folder, now)
        return exit_code, json.loads(printed.getvalue())

    def send(
        self, kind: str, person: str, company: str = "Acme", text: str = "", now: datetime = NOW
    ) -> tuple[int, dict[str, Any]]:
        text_option = ["--text-file", self.write_text(f"{kind}-{len(text)}.txt", text)] if text else []
        options = ["--kind", kind, "--job", "li-4100000001", "--company", company, "--person", person]
        return self.run("record", *options, *text_option, now=now)


class FolderTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = SearchFolderOnDisk(Path(self.enterContext(tempfile.TemporaryDirectory())).resolve())


class InviteTests(FolderTestCase):
    def test_records_an_invite_without_a_note(self) -> None:
        exit_code, printed = self.disk.send("invite", ANA)

        self.assertEqual(exit_code, 0)
        self.assertEqual(printed["recorded"]["person"], ANA)

    def test_refuses_a_second_invite_to_the_same_person_with_another_link(self) -> None:
        self.disk.send("invite", ANA)

        exit_code, printed = self.disk.send("invite", ANA_SHARED, now=NOW + timedelta(days=400))

        self.assertEqual(exit_code, 2)
        self.assertIn("Already sent the invite", printed["error"])

    def test_refuses_a_note_longer_than_linkedin_takes(self) -> None:
        exit_code, printed = self.disk.send("invite", ANA, text="x" * 201)

        self.assertEqual(exit_code, 2)
        self.assertIn("1-200 characters", printed["error"])


class MessageTests(FolderTestCase):
    def test_sends_the_ask_to_the_person_who_was_invited(self) -> None:
        self.disk.send("invite", ANA)

        exit_code, _ = self.disk.send("message", ANA, text=ASK_ANA, now=NOW + timedelta(days=2))

        self.assertEqual(exit_code, 0)

    def test_requires_the_text_to_record_a_message(self) -> None:
        exit_code, printed = self.disk.send("message", ANA)

        self.assertEqual(exit_code, 2)
        self.assertIn("--text-file", printed["error"])

    def test_refuses_a_second_message_to_the_same_person_within_90_days(self) -> None:
        self.disk.send("message", ANA, text=ASK_ANA)

        exit_code, printed = self.disk.send("message", ANA, text=ASK_RUI, now=NOW + timedelta(days=30))

        self.assertEqual(exit_code, 2)
        self.assertIn("Already sent the message", printed["error"])

    def test_refuses_a_text_that_only_changes_the_name(self) -> None:
        self.disk.send("message", ANA, company="Acme", text=ASK_ANA)

        exit_code, printed = self.disk.send("message", RUI, company="Globex", text=ASK_ANA.replace("Ana", "Rui"))

        self.assertEqual(exit_code, 2)
        self.assertIn("repeats the one sent", printed["error"])


class CompanyTests(FolderTestCase):
    def test_refuses_a_second_person_at_the_same_company(self) -> None:
        self.disk.send("invite", ANA, company="Grupo Boticário")

        exit_code, printed = self.disk.send("invite", RUI, company="grupo boticario", now=NOW + timedelta(days=10))

        self.assertEqual(exit_code, 2)
        self.assertIn("one person per company", printed["error"])

    def test_allows_another_person_at_the_company_after_60_days(self) -> None:
        self.disk.send("invite", ANA)

        exit_code, _ = self.disk.send("invite", RUI, now=NOW + timedelta(days=61))

        self.assertEqual(exit_code, 0)


class LimitTests(FolderTestCase):
    def test_refuses_an_invite_over_the_daily_limit(self) -> None:
        self.disk.write_limits(invites=1, messages=1)
        self.disk.send("invite", ANA, company="Acme")

        exit_code, printed = self.disk.send("invite", RUI, company="Globex")

        self.assertEqual(exit_code, 2)
        self.assertIn("Daily limit reached: 1 of 1 invites", printed["error"])

    def test_check_tells_how_many_are_left_without_recording(self) -> None:
        options = ["--kind", "invite", "--job", "li-4100000001", "--company", "Acme", "--person", ANA]

        exit_code, printed = self.disk.run("check", *options)

        self.assertEqual((exit_code, printed), (0, {"allowed": True, "left": 10}))
        self.assertFalse((self.disk.root / LOG).exists())

    def test_check_answers_why_an_action_is_not_allowed(self) -> None:
        self.disk.send("invite", ANA)
        options = ["--kind", "invite", "--job", "li-4100000001", "--company", "Acme", "--person", ANA]

        exit_code, printed = self.disk.run("check", *options)

        self.assertEqual(exit_code, 0)
        self.assertFalse(printed["allowed"])


class InputTests(FolderTestCase):
    def test_refuses_a_link_that_is_not_a_profile(self) -> None:
        exit_code, printed = self.disk.send("invite", "https://www.linkedin.com/company/acme/")

        self.assertEqual(exit_code, 2)
        self.assertIn("LinkedIn profile link", printed["error"])

    def test_refuses_a_job_id_in_another_shape(self) -> None:
        options = ["--kind", "invite", "--job", "../jobs", "--company", "Acme", "--person", ANA]

        exit_code, printed = self.disk.run("record", *options)

        self.assertEqual(exit_code, 2)
        self.assertIn("Orbit job id", printed["error"])

    def test_refuses_an_unknown_kind(self) -> None:
        exit_code, printed = self.disk.send("connection", ANA)

        self.assertEqual(exit_code, 2)
        self.assertIn("invite, message", printed["error"])

    def test_refuses_a_text_file_out_of_the_folder(self) -> None:
        options = ["--kind", "message", "--job", "li-4100000001", "--company", "Acme", "--person", ANA]

        exit_code, printed = self.disk.run("record", *options, "--text-file", "../secret.txt")

        self.assertEqual(exit_code, 2)
        self.assertIn("Expected a path inside", printed["error"])


class SummaryTests(FolderTestCase):
    def test_today_counts_what_went_out_and_what_is_left(self) -> None:
        self.disk.send("invite", ANA)

        _, printed = self.disk.run("today")

        self.assertEqual(printed["done"], {"invite": 1, "message": 0})
        self.assertEqual(printed["left"], {"invite": 9, "message": 10})

    def test_pending_lists_the_people_invited_and_not_asked_yet(self) -> None:
        self.disk.send("invite", ANA, company="Acme")
        self.disk.send("invite", RUI, company="Globex")
        self.disk.send("message", ANA_SHARED, company="Acme", text=ASK_ANA, now=NOW + timedelta(days=1))

        _, printed = self.disk.run("pending")

        expected = {"person": RUI, "company": "Globex", "jobId": "li-4100000001", "day": "2026-12-16"}
        self.assertEqual(printed, {"pending": [expected]})


if __name__ == "__main__":
    unittest.main()
