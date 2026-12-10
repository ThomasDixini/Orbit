"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import smtplib
import tempfile
import unittest
from email.message import EmailMessage
from pathlib import Path
from typing import Any

import send_application
from send_application import SENT_LOG, Mailer, ResumeFolder, main

PDF_NAME = "Ana Lima - Acme - li-1.pdf"
PDF_BYTES = b"%PDF-1.7 fake resume"
# A made-up Vault key, spaced as Google shows app passwords; the script must drop the spaces.
VAULT_KEY = "abcd efgh ijkl mnop"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(send_application))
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


class ResumeFolderOnDisk:
    """A temporary resume folder with one job's message and reviewed PDF, and a Vault key file."""

    def __init__(self) -> None:
        self._folder = tempfile.TemporaryDirectory()
        self.root = Path(self._folder.name)
        (self.root / "out").mkdir()
        (self.root / "mail").mkdir()
        (self.root / "out" / PDF_NAME).write_bytes(PDF_BYTES)
        (self.root / "mail" / "li-1.txt").write_text("Olá, segue meu currículo.\n", encoding="utf-8")
        self.key_file = self.root.parent / f"{self.root.name}-key"
        self.key_file.write_text(VAULT_KEY, encoding="utf-8")

    def arguments(self, **overrides: str) -> list[str]:
        values = {
            "--job-id": "li-1", "--to": "vagas@acme.com.br", "--subject": "Candidatura: Dev .NET - Ana Lima",
            "--body-file": "mail/li-1.txt", "--attachment": f"out/{PDF_NAME}", "--from-address": "ana@example.com",
            "--from-name": "Ana Lima", "--password-file": str(self.key_file), **overrides,
        }
        return [part for option, value in values.items() if value is not None for part in (option, value)]

    def run(self, mailer: Mailer, *extra: str, **overrides: str) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main([*self.arguments(**overrides), *extra], ResumeFolder(self.root), mailer)
        return code, json.loads(output.getvalue())

    def close(self) -> None:
        self.key_file.unlink(missing_ok=True)
        self._folder.cleanup()


class SendApplicationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = ResumeFolderOnDisk()
        self.addCleanup(self.folder.close)

    def test_sends_the_message_with_the_resume_pdf(self) -> None:
        mailer = FakeMailer()

        code, result = self.folder.run(mailer)

        self.assertEqual(code, 0)
        [(message, address, password)] = mailer.sent
        self.assertEqual((address, password), ("ana@example.com", "abcdefghijklmnop"))
        self.assertEqual(message["From"], "Ana Lima <ana@example.com>")
        self.assertEqual(message["To"], "vagas@acme.com.br")
        self.assertEqual(message["Subject"], "Candidatura: Dev .NET - Ana Lima")
        self.assertEqual(message.get_body(("plain",)).get_content(), "Olá, segue meu currículo.\n")
        [attachment] = list(message.iter_attachments())
        self.assertEqual((attachment.get_filename(), attachment.get_content()), (PDF_NAME, PDF_BYTES))
        self.assertEqual(result["sent"]["attachment"], PDF_NAME)

    def test_logs_the_job_and_refuses_to_send_it_again(self) -> None:
        mailer = FakeMailer()
        self.folder.run(mailer)

        code, result = self.folder.run(mailer)

        self.assertEqual(code, 2)
        self.assertIn('"li-1" is in sent-log.jsonl', result["error"])
        self.assertEqual(len(mailer.sent), 1)
        [entry] = (self.folder.root / SENT_LOG).read_text(encoding="utf-8").splitlines()
        self.assertEqual(json.loads(entry)["to"], "vagas@acme.com.br")

    def test_checks_without_sending_on_a_dry_run(self) -> None:
        mailer = FakeMailer()

        code, result = self.folder.run(mailer, "--dry-run", **{"--password-file": None})

        self.assertEqual(code, 0)
        self.assertEqual(mailer.sent, [])
        self.assertFalse(result["checked"]["alreadySent"])
        self.assertFalse((self.folder.root / SENT_LOG).exists())

    def test_tells_on_a_dry_run_that_the_job_was_already_sent(self) -> None:
        self.folder.run(FakeMailer())

        _, result = self.folder.run(FakeMailer(), "--dry-run")

        self.assertTrue(result["checked"]["alreadySent"])


class RefusalTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = ResumeFolderOnDisk()
        self.addCleanup(self.folder.close)

    def assert_refused(self, expected: str, *extra: str, **overrides: str) -> None:
        mailer = FakeMailer()

        code, result = self.folder.run(mailer, *extra, **overrides)

        self.assertEqual(code, 2)
        self.assertIn(expected, result["error"])
        self.assertEqual(mailer.sent, [])

    def test_refuses_a_document_that_is_not_a_reviewed_pdf(self) -> None:
        (self.folder.root / "out" / "resume.docx").write_bytes(b"docx")

        self.assert_refused("Expected the attachment to be a PDF", **{"--attachment": "out/resume.docx"})

    def test_refuses_a_pdf_outside_the_out_folder(self) -> None:
        (self.folder.root / "other.pdf").write_bytes(PDF_BYTES)

        self.assert_refused("Expected the attachment to be a PDF", **{"--attachment": "other.pdf"})

    def test_refuses_a_pdf_the_user_has_not_exported(self) -> None:
        self.assert_refused("Export it from the .docx first", **{"--attachment": "out/missing.pdf"})

    def test_refuses_a_path_out_of_the_resume_folder(self) -> None:
        self.assert_refused("Expected a path inside", **{"--body-file": "../outside.txt"})

    def test_refuses_more_than_one_recipient(self) -> None:
        self.assert_refused("one e-mail address", **{"--to": "a@acme.com, b@acme.com"})

    def test_refuses_a_subject_that_breaks_the_header(self) -> None:
        self.assert_refused("one-line subject", **{"--subject": "Hi\nBcc: x@evil.test"})

    def test_refuses_an_empty_message(self) -> None:
        (self.folder.root / "mail" / "li-1.txt").write_text("  \n", encoding="utf-8")

        self.assert_refused("Expected a message of 1-10000 characters")

    def test_refuses_to_send_without_the_password_file(self) -> None:
        self.assert_refused("Expected --password-file", **{"--password-file": None})


class MailServerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = ResumeFolderOnDisk()
        self.addCleanup(self.folder.close)

    def test_explains_a_refused_sign_in_without_showing_the_password(self) -> None:
        refused = smtplib.SMTPAuthenticationError(535, b"Username and Password not accepted")

        code, result = self.folder.run(FakeMailer(refused))

        self.assertEqual(code, 2)
        self.assertIn("refused the sign-in (535)", result["error"])
        self.assertNotIn("abcd", json.dumps(result))
        self.assertFalse((self.folder.root / SENT_LOG).exists())

    def test_reports_a_connection_failure_and_logs_nothing(self) -> None:
        code, result = self.folder.run(FakeMailer(ConnectionRefusedError("connection refused")))

        self.assertEqual(code, 2)
        self.assertIn("Could not send: ConnectionRefusedError", result["error"])
        self.assertFalse((self.folder.root / SENT_LOG).exists())


if __name__ == "__main__":
    unittest.main()
