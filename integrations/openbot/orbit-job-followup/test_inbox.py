"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-followup"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import re
import tempfile
import unittest
from datetime import date
from email.message import EmailMessage
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

import followup_files
import inbox
from followup_files import FollowupError, FollowupFolder
from inbox import HEADER_FIELDS, ImapServer, fetched, main

OWN_ADDRESS = "ana.lima@gmail.com"
# A made-up Vault key, spaced as Google shows app passwords; the scripts must drop the spaces.
VAULT_KEY = "abcd efgh ijkl mnop"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(inbox))
    tests.addTests(doctest.DocTestSuite(followup_files))
    return tests


def job(job_id: str, company: str, status: str, url: str | None = None, notes: str = "") -> dict[str, Any]:
    """A job as GET /jobs returns it."""
    return {
        "id": job_id, "title": "Desenvolvedor .NET", "company": company, "url": url, "notes": notes,
        "status": status, "statusChanges": [{"status": status, "on": "2026-12-01"}],
    }


JOBS = [
    job("gh-1", "Acme Pagamentos S.A.", "applied", url="https://careers.acme.com.br/jobs/1"),
    job("li-2", "Northwind", "inReview", url="https://www.linkedin.com/jobs/view/2",
        notes="Candidatura enviada por e-mail para talent@northwind.io em 2026-12-01."),
    job("gupy-3", "Faro Tecnologia", "applied", url="https://faro.gupy.io/jobs/3"),
    job("li-4", "Old Corp", "rejected"),
    job("li-5", "Later Inc", "saved"),
]


def mail(sender: str, subject: str, body: str, day: str = "Tue, 08 Dec 2026 10:00:00 -0300",
         html: bool = False) -> bytes:
    """One e-mail as the server stores it."""
    message = EmailMessage()
    message["From"] = sender
    message["To"] = OWN_ADDRESS
    message["Subject"] = subject
    message["Date"] = day
    message["Message-ID"] = f"<{abs(hash((sender, subject)))}@mail.test>"
    message.set_content(f"<html><body><p>{body}</p></body></html>" if html else body,
                        subtype="html" if html else "plain")
    return message.as_bytes()


MAILBOX = {
    "1": mail("Recrutamento Acme <rh@acme.com.br>", "Sua candidatura", "Recebemos sua candidatura."),
    "2": mail("Talent <talent@northwind.io>", "Next steps", "We would like to schedule a call."),
    "3": mail("Gupy <no-reply@gupy.io>", "Atualização do processo", "A Faro Tecnologia atualizou seu processo."),
    "4": mail("Gupy <no-reply@gupy.io>", "Vagas para você", "Confira novas vagas da semana."),
    "5": mail("Loja <news@shop.test>", "Promoção", "Só hoje."),
    "6": mail("Maria <maria.rh@gmail.com>", "Entrevista - Acme Pagamentos", "Podemos conversar amanhã?"),
    "7": mail("Old Corp <rh@oldcorp.com>", "Old Corp: feedback", "Obrigado pelo interesse."),
    "8": mail("Greenhouse <no-reply@greenhouse.io>", "Update", "Northwind &amp; you: <b>next</b> round",
              html=True),
    "9": mail("Talent <talent@northwind.io>", "Antigo", "Mensagem velha.", day="Mon, 02 Nov 2026 10:00:00 -0300"),
    "10": mail(f"Ana <{OWN_ADDRESS}>", "Re: Acme Pagamentos", "Minha própria resposta."),
}


class FakeImapClient:
    """Answers like imaplib's IMAP4.uid from a dictionary of stored messages, and remembers what was opened."""

    def __init__(self, messages: dict[str, bytes], uid_after_bytes: bool = False) -> None:
        self.messages = messages
        self.uid_after_bytes = uid_after_bytes
        self.opened: list[str] = []

    def uid(self, command: str, *args: str | None) -> tuple[str, list[object]]:
        if command == "SEARCH":
            return "OK", [" ".join(self.since(str(args[-1]))).encode()]
        uids, spec = str(args[0]).split(","), str(args[1])
        if spec != HEADER_FIELDS:
            self.opened += uids
        return "OK", [part for uid in uids for part in self.answer(uid, spec)]

    def since(self, imap_day: str) -> list[str]:
        first = parsedate_to_datetime(f"{imap_day.replace('-', ' ')} 00:00:00 -0300").date()
        return [uid for uid, raw in self.messages.items() if inbox.parse_header(uid, raw).day >= first.isoformat()]

    def answer(self, uid: str, spec: str) -> list[object]:
        raw = self.messages[uid]
        content = raw.split(b"\n\n")[0] if spec == HEADER_FIELDS else raw
        if self.uid_after_bytes:
            return [(f"{uid} (BODY[] {{{len(content)}}}".encode(), content), f" UID {uid})".encode()]
        return [(f"{uid} (UID {uid} BODY[] {{{len(content)}}}".encode(), content), b")"]


class FollowupFolderOnDisk:
    """A temporary follow-up folder holding the saved jobs, next to a Vault key file."""

    def __init__(self) -> None:
        self._folder = tempfile.TemporaryDirectory()
        self.root = Path(self._folder.name) / "followup"
        self.root.mkdir()
        self.folder = FollowupFolder(self.root)
        self.key_file = Path(self._folder.name) / "vault-key"
        self.key_file.write_text(VAULT_KEY, encoding="utf-8")
        self.write("jobs.json", json.dumps(JOBS))

    def write(self, name: str, content: str) -> str:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return name

    def close(self) -> None:
        self._folder.cleanup()


class InboxTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = FollowupFolderOnDisk()
        self.addCleanup(self.disk.close)
        self.client = FakeImapClient(MAILBOX)
        self.signed_in: list[tuple[str, str, str, str]] = []

    def connector(self, host: str, address: str, password: str, mailbox: str) -> ImapServer:
        self.signed_in.append((host, address, password, mailbox))
        return ImapServer(self.client)

    def scan(self, *extra: str, jobs: str = "jobs.json") -> tuple[int, dict[str, Any]]:
        argv = ["--jobs", jobs, "--since", "2026-12-01", "--address", OWN_ADDRESS,
                "--password-file", str(self.disk.key_file), *extra]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, self.connector)
        return code, json.loads(output.getvalue())

    def test_reports_the_mail_about_each_waiting_job(self) -> None:
        code, result = self.scan()

        self.assertEqual(code, 0)
        found = {message["uid"]: message["jobIds"] for message in result["messages"]}
        self.assertEqual(found, {"1": ["gh-1"], "2": ["li-2"], "3": ["gupy-3"], "6": ["gh-1"], "8": ["li-2"]})
        self.assertEqual(result["scanned"], 9)

    def test_never_opens_mail_about_anything_else(self) -> None:
        self.scan()

        self.assertEqual(sorted(self.client.opened, key=int), ["1", "2", "3", "4", "6", "8"])

    def test_lists_job_site_mail_that_names_no_tracked_company_without_its_text(self) -> None:
        _, result = self.scan()

        self.assertEqual(result["unmatched"], [
            {"from": "Gupy", "address": "no-reply@gupy.io", "subject": "Vagas para você", "date": "2026-12-08"},
        ])

    def test_gives_the_header_and_text_of_each_message(self) -> None:
        _, result = self.scan()

        first = next(message for message in result["messages"] if message["uid"] == "1")
        self.assertEqual(
            {key: first[key] for key in ("from", "address", "subject", "date", "text")},
            {"from": "Recrutamento Acme", "address": "rh@acme.com.br", "subject": "Sua candidatura",
             "date": "2026-12-08", "text": "Recebemos sua candidatura."},
        )
        self.assertRegex(first["messageId"], r"^<\d+@mail\.test>$")

    def test_reads_an_html_message_as_plain_text(self) -> None:
        _, result = self.scan()

        html = next(message for message in result["messages"] if message["uid"] == "8")
        self.assertEqual(html["text"], "Northwind & you: next round")

    def test_skips_the_messages_handled_in_earlier_runs(self) -> None:
        handled = [inbox.parse_header(uid, MAILBOX[uid]).message_id for uid in ("1", "4")]
        self.disk.write("handled.txt", "\n".join(handled) + "\n")

        _, result = self.scan()

        self.assertEqual(result["handled"], 2)
        self.assertEqual(result["unmatched"], [])
        self.assertNotIn("1", [message["uid"] for message in result["messages"]])
        self.assertNotIn("1", self.client.opened)

    def test_signs_in_with_the_app_password_without_its_spaces(self) -> None:
        self.scan("--mailbox", "[Gmail]/All Mail")

        self.assertEqual(self.signed_in, [("imap.gmail.com", OWN_ADDRESS, "abcdefghijklmnop", "[Gmail]/All Mail")])

    def test_reads_the_uid_when_the_server_sends_it_after_the_message(self) -> None:
        self.client = FakeImapClient(MAILBOX, uid_after_bytes=True)

        _, result = self.scan()

        self.assertEqual(len(result["messages"]), 5)

    def test_reports_a_refused_sign_in(self) -> None:
        def refuse(host: str, address: str, password: str, mailbox: str) -> ImapServer:
            raise FollowupError("The mail server refused the sign-in: check the app password")
        argv = ["--jobs", "jobs.json", "--address", OWN_ADDRESS, "--password-file", str(self.disk.key_file)]
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, refuse)

        self.assertEqual(code, 2)
        self.assertNotIn("abcd", output.getvalue())
        self.assertIn("refused the sign-in", json.loads(output.getvalue())["error"])

    def test_requires_the_password_file(self) -> None:
        argv = ["--jobs", "jobs.json", "--address", OWN_ADDRESS]
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, self.connector)

        self.assertEqual(code, 2)
        self.assertIn("Expected --password-file", json.loads(output.getvalue())["error"])

    def test_refuses_a_jobs_file_out_of_the_folder(self) -> None:
        code, result = self.scan(jobs="../jobs.json")

        self.assertEqual(code, 2)
        self.assertIn("Expected a path inside", result["error"])

    def test_refuses_a_jobs_file_that_is_not_a_list(self) -> None:
        name = self.disk.write("job.json", json.dumps(JOBS[0]))

        code, result = self.scan(jobs=name)

        self.assertEqual(code, 2)
        self.assertIn("to hold the JSON list GET /jobs answers, received dict", result["error"])

    def test_refuses_an_address_that_is_not_one(self) -> None:
        argv = ["--jobs", "jobs.json", "--address", "ana", "--password-file", str(self.disk.key_file)]
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(argv, self.disk.folder, self.connector)

        self.assertEqual(code, 2)
        self.assertIn("Expected the Gmail address to be one e-mail address", json.loads(output.getvalue())["error"])


class PieceTests(unittest.TestCase):
    def test_a_company_name_matches_only_as_whole_words(self) -> None:
        tracker = inbox.Tracker("j", inbox.company_names("Acme"), ())

        self.assertTrue(tracker.names_in(inbox.fold("Entrevista na ACME amanhã")))
        self.assertFalse(tracker.names_in(inbox.fold("Acmetech abriu vagas")))

    def test_a_mail_provider_or_job_site_is_never_a_company_domain(self) -> None:
        self.assertEqual(
            [inbox.company_domain(domain) for domain in ("gmail.com", "mail.gupy.io", "rh.acme.com.br", "")],
            [None, None, "acme.com.br", None],
        )

    def test_skips_fetch_answer_parts_without_a_uid(self) -> None:
        self.assertEqual(fetched([(b"1 (BODY[] {3}", b"abc"), b")", b"* OK"]), {})

    def test_a_message_without_a_readable_body_has_no_text(self) -> None:
        message = EmailMessage()
        message["Subject"] = "Anexo"
        message.add_attachment(b"%PDF", maintype="application", subtype="pdf", filename="a.pdf")

        self.assertEqual(inbox.text_of(message.as_bytes()), "")

    def test_reads_an_unreadable_date_as_no_day(self) -> None:
        self.assertEqual(inbox.day_of("ontem"), "")

    def test_asks_the_server_for_the_messages_since_a_day_in_english(self) -> None:
        client = FakeImapClient(MAILBOX)

        uids = ImapServer(client).since(date(2026, 12, 8))

        self.assertEqual(sorted(uids, key=int), ["1", "2", "3", "4", "5", "6", "7", "8", "10"])
        self.assertTrue(re.fullmatch(r"\d{2}-[A-Z][a-z]{2}-\d{4}", inbox.imap_day(date(2026, 1, 9))))


if __name__ == "__main__":
    unittest.main()
