"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-followup"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import smtplib
import unittest
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Any

import send_reply
from followup_files import SENT_LOG
from send_reply import Mailer, main
from test_inbox import FollowupFolderOnDisk

NOW = datetime(2026, 12, 10, 9, 30, tzinfo=timezone(timedelta(hours=-3)))
COMPANY_MESSAGE = "<convite-123@acme.com.br>"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(send_reply))
    return tests


class FakeMailer(Mailer):
    """Keeps the messages instead of sending them; a failure set beforehand is raised instead."""

    def __init__(self, failure: Exception | None = None) -> None:
        super().__init__()
        self.failure = failure
        self.sent: list[tuple[EmailMessage, str, str]] = []

    def send(self, message: EmailMessage, address: str, password: str) -> None:
        if self.failure is not None:
            raise self.failure
        self.sent.append((message, address, password))


class SendReplyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = FollowupFolderOnDisk()
        self.addCleanup(self.disk.close)
        self.mailer = FakeMailer()
        self.disk.write("mail/gh-1-1.txt", "Olá, Marina! Posso na quinta às 10h ou na sexta às 14h.\n")

    def send(self, kind: str = "reply", now: datetime = NOW, **overrides: str | None) -> tuple[int, dict[str, Any]]:
        values: dict[str, str | None] = {
            "--job-id": "gh-1", "--kind": kind, "--to": "marina@acme.com.br",
            "--subject": "Re: Entrevista - Desenvolvedor .NET", "--body-file": "mail/gh-1-1.txt",
            "--in-reply-to": COMPANY_MESSAGE if kind == "reply" else None,
            "--references": "<vaga-1@acme.com.br>" if kind == "reply" else None,
            "--from-address": "ana.lima@gmail.com", "--from-name": "Ana Lima",
            "--password-file": str(self.disk.key_file), **overrides,
        }
        argv = [part for option, value in values.items() if value is not None for part in (option, value)]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, self.mailer, now)
        return code, json.loads(output.getvalue())

    def log(self) -> list[dict[str, Any]]:
        path = self.disk.root / SENT_LOG
        return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []

    def test_replies_in_the_company_thread(self) -> None:
        code, result = self.send()

        self.assertEqual(code, 0)
        [(message, address, password)] = self.mailer.sent
        self.assertEqual((address, password), ("ana.lima@gmail.com", "abcdefghijklmnop"))
        self.assertEqual(message["In-Reply-To"], COMPANY_MESSAGE)
        self.assertEqual(message["References"], f"<vaga-1@acme.com.br> {COMPANY_MESSAGE}")
        self.assertEqual(message["From"], "Ana Lima <ana.lima@gmail.com>")
        self.assertEqual(message.get_content(), "Olá, Marina! Posso na quinta às 10h ou na sexta às 14h.\n")
        self.assertEqual(result["sent"]["inReplyTo"], COMPANY_MESSAGE)

    def test_logs_the_reply_and_refuses_a_second_one_to_the_same_message(self) -> None:
        self.send()

        code, result = self.send()

        self.assertEqual(code, 2)
        self.assertEqual(result["error"], f"Already replied to {COMPANY_MESSAGE}")
        self.assertEqual(len(self.mailer.sent), 1)
        self.assertEqual([entry["kind"] for entry in self.log()], ["reply"])

    def test_requires_the_message_a_reply_answers(self) -> None:
        code, result = self.send(**{"--in-reply-to": None})

        self.assertEqual(code, 2)
        self.assertIn("Expected --in-reply-to with the one Message-ID", result["error"])

    def test_refuses_a_message_id_in_another_shape(self) -> None:
        code, result = self.send(**{"--in-reply-to": "convite-123@acme.com.br"})

        self.assertEqual(code, 2)
        self.assertIn("Expected --in-reply-to as Message-IDs", result["error"])

    def test_sends_a_follow_up_as_a_new_message(self) -> None:
        code, result = self.send(kind="followUp", **{"--subject": "Candidatura: Desenvolvedor .NET"})

        self.assertEqual(code, 0)
        [(message, _, _)] = self.mailer.sent
        self.assertIsNone(message["In-Reply-To"])
        self.assertEqual((result["sent"]["kind"], result["sent"]["day"]), ("followUp", "2026-12-10"))

    def test_refuses_a_second_follow_up_within_a_week(self) -> None:
        self.send(kind="followUp", now=NOW - timedelta(days=6))

        code, result = self.send(kind="followUp")

        self.assertEqual(code, 2)
        self.assertEqual(
            result["error"], 'Expected 7 days between follow-ups, but the last one for "gh-1" was on 2026-12-04'
        )

    def test_refuses_more_follow_ups_than_allowed(self) -> None:
        self.send(kind="followUp", now=NOW - timedelta(days=20))
        self.send(kind="followUp", now=NOW - timedelta(days=10))

        code, result = self.send(kind="followUp")

        self.assertEqual(code, 2)
        self.assertEqual(result["error"], 'Expected at most 2 follow-ups for "gh-1", and 2 were sent')

    def test_checks_without_sending_on_a_dry_run(self) -> None:
        self.send()

        code, result = self.dry_run()

        self.assertEqual(code, 0)
        self.assertEqual(result["checked"]["refused"], f"Already replied to {COMPANY_MESSAGE}")
        self.assertEqual(len(self.mailer.sent), 1)

    def dry_run(self) -> tuple[int, dict[str, Any]]:
        argv = [
            "--job-id", "gh-1", "--kind", "reply", "--to", "marina@acme.com.br", "--subject", "Re: Entrevista",
            "--body-file", "mail/gh-1-1.txt", "--in-reply-to", COMPANY_MESSAGE, "--from-address",
            "ana.lima@gmail.com", "--from-name", "Ana Lima", "--dry-run",
        ]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, self.mailer, NOW)
        return code, json.loads(output.getvalue())

    def test_refuses_a_subject_that_breaks_the_header(self) -> None:
        code, result = self.send(**{"--subject": "Oi\nBcc: x@evil.test"})

        self.assertEqual(code, 2)
        self.assertIn("one-line subject", result["error"])

    def test_refuses_a_body_out_of_the_folder(self) -> None:
        code, result = self.send(**{"--body-file": "../mail.txt"})

        self.assertEqual(code, 2)
        self.assertIn("Expected a path inside", result["error"])

    def test_refuses_an_empty_message(self) -> None:
        self.disk.write("mail/gh-1-1.txt", " \n")

        code, result = self.send()

        self.assertEqual(code, 2)
        self.assertIn("Expected a message of 1-5000 characters", result["error"])

    def test_refuses_a_job_id_in_another_shape(self) -> None:
        code, result = self.send(**{"--job-id": "gh 1"})

        self.assertEqual(code, 2)
        self.assertIn("Expected the job id", result["error"])

    def test_explains_a_refused_sign_in_without_showing_the_password(self) -> None:
        self.mailer = FakeMailer(smtplib.SMTPAuthenticationError(535, b"Username and Password not accepted"))

        code, result = self.send()

        self.assertEqual(code, 2)
        self.assertIn("refused the sign-in (535)", result["error"])
        self.assertNotIn("abcd", json.dumps(result))
        self.assertEqual(self.log(), [])

    def test_reports_a_connection_failure_and_logs_nothing(self) -> None:
        self.mailer = FakeMailer(ConnectionRefusedError("connection refused"))

        code, result = self.send()

        self.assertEqual(code, 2)
        self.assertIn("Could not send: ConnectionRefusedError", result["error"])
        self.assertEqual(self.log(), [])


if __name__ == "__main__":
    unittest.main()
