"""Finds the e-mails about the user's applications in their Gmail, without touching any other message.

Usage:
    python inbox.py --jobs jobs.json --since 2026-11-25 --address "<contact.email>" \
        --password-file "<GMAIL_APP_PASSWORD key file>"

`jobs.json` is the saved answer of GET /jobs, in the follow-up folder (`~/OpenBot/Shared/job-search/followup`
unless ORBIT_FOLLOWUP_DIR names another). Only the jobs still waiting on a company count: applied, in review,
interview or offer. The script signs in over IMAP read-only, reads only the sender, subject and date of the
mail since `--since`, and opens a message only when it may be about one of those jobs:
- the sender's domain is the company's, from the job's link or the addresses in its notes;
- the subject or the sender's name holds the company's name;
- the sender is an ATS or a job site, and the message names the company. When it does not, only its sender,
  subject and date are reported, under "unmatched".
Nothing is marked as read, moved or deleted. A message whose Message-ID is a line of `handled.txt` in the
folder was dealt with in an earlier run: it is not opened again, only counted.

Prints one JSON line: {"scanned": n, "handled": n, "messages": [...], "unmatched": [...]}, or {"error": "..."}
with exit code 2. The password is never printed.
"""

from __future__ import annotations

import argparse
import imaplib
import json
import re
import ssl
import sys
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from email import message_from_bytes, policy
from email.message import EmailMessage
from email.utils import parseaddr, parsedate_to_datetime
from html import unescape
from typing import Protocol, cast
from urllib.parse import urlsplit

from followup_files import (
    FollowupError, FollowupFolder, Job, contacts_of, is_active, read_jobs, read_password, require_address,
)

ATS_DOMAINS = (
    "greenhouse.io", "lever.co", "ashbyhq.com", "gupy.io", "workable.com", "smartrecruiters.com",
    "myworkday.com", "myworkdayjobs.com", "workday.com", "recruitee.com", "teamtailor.com", "bamboohr.com",
    "icims.com", "taleo.net", "successfactors.com", "solides.com.br", "solides.jobs", "kenoby.com",
    "vagas.com.br", "catho.com.br", "infojobs.com.br", "indeed.com", "indeedemail.com", "linkedin.com",
    "glassdoor.com", "hackerrank.com", "codility.com", "coderbyte.com",
)
FREE_DOMAINS = (
    "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "yahoo.com.br",
    "icloud.com", "proton.me", "protonmail.com", "uol.com.br", "bol.com.br",
)
LEGAL_WORDS = {
    "sa", "s.a.", "s.a", "s/a", "ltda", "ltda.", "inc", "inc.", "llc", "ltd", "ltd.", "gmbh", "corp", "eireli",
}
SECOND_LEVEL = ("com.br", "net.br", "org.br", "co.uk", "com.au", "com.mx", "com.ar", "co.jp")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
HEADER_FIELDS = "(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID REFERENCES)])"
WHOLE_MESSAGE = "(BODY.PEEK[]<0.200000>)"
HANDLED = "handled.txt"
MAX_TEXT = 3000
BATCH = 200
MIN_NAME = 3
DEFAULT_DAYS = 14


class ImapClient(Protocol):
    """The part of imaplib.IMAP4 the script uses."""

    def uid(
        self, command: str, first: str | None, second: str, third: str | None = None
    ) -> tuple[str, list[object]]: ...


def fold(text: str) -> str:
    """Text as compared: no accents, no case, single spaces.

    >>> fold("  Ação   Pagamentos ")
    'acao pagamentos'
    """
    plain = unicodedata.normalize("NFKD", text)
    return " ".join("".join(c for c in plain if not unicodedata.combining(c)).casefold().split())


def company_names(company: str) -> tuple[str, ...]:
    """The ways a company's name shows up in mail: whole, and without "S.A.", "Ltda" or "Inc".

    >>> company_names("Acme Pagamentos S.A.")
    ('acme pagamentos s.a.', 'acme pagamentos')
    """
    whole = fold(company)
    core = " ".join(word for word in whole.replace(",", " ").split() if word not in LEGAL_WORDS)
    return tuple(name for name in dict.fromkeys((whole, core)) if len(name) >= MIN_NAME)


def registrable_domain(host: str) -> str:
    """The part of a host a company owns.

    >>> registrable_domain("careers.acme.com.br")
    'acme.com.br'
    >>> registrable_domain("jobs.acme.io")
    'acme.io'
    """
    labels = host.lower().strip(".").split(".")
    size = 3 if ".".join(labels[-2:]) in SECOND_LEVEL else 2
    return ".".join(labels[-size:])


def is_listed(domain: str, listed: tuple[str, ...]) -> bool:
    """Whether a domain is one of a list, or below one of them.

    >>> is_listed("mail.gupy.io", ATS_DOMAINS)
    True
    """
    return any(domain == entry or domain.endswith("." + entry) for entry in listed)


def domain_of(address: str) -> str:
    """The domain of an e-mail address, lowercased."""
    return address.rpartition("@")[2].lower()


def company_domain(domain: str) -> str | None:
    """A domain that can only be the company's: not a mail provider, an ATS or a job site."""
    if not domain or is_listed(domain, FREE_DOMAINS) or is_listed(domain, ATS_DOMAINS):
        return None
    return registrable_domain(domain)


@dataclass(frozen=True)
class Tracker:
    """What identifies mail about one job."""

    job_id: str
    names: tuple[str, ...]
    domains: tuple[str, ...]

    @classmethod
    def of(cls, job: Job, contacts: list[str]) -> Tracker:
        """The names and domains of a job's company."""
        host = urlsplit(job.get("url") or "").hostname or ""
        found = [company_domain(host)] + [company_domain(domain_of(address)) for address in contacts]
        domains = tuple(dict.fromkeys(domain for domain in found if domain))
        return cls(job["id"], company_names(job.get("company") or ""), domains)

    def names_in(self, folded: str) -> bool:
        """Whether a folded text names the company as a whole word."""
        return any(re.search(rf"(?<!\w){re.escape(name)}(?!\w)", folded) for name in self.names)

    def owns(self, domain: str) -> bool:
        """Whether a sender's domain is the company's."""
        return any(domain == owned or domain.endswith("." + owned) for owned in self.domains)


@dataclass(frozen=True)
class Header:
    """The sender, subject and date of one message, read without opening it."""

    uid: str
    sender: str
    address: str
    subject: str
    day: str
    message_id: str
    references: str


def parse_header(uid: str, raw: bytes) -> Header:
    """The header fields of one message."""
    message = cast(EmailMessage, message_from_bytes(raw, policy=policy.default))
    sender, address = parseaddr(str(message.get("From", "")))
    return Header(
        uid=uid, sender=sender, address=address.lower(), subject=str(message.get("Subject", "")),
        day=day_of(str(message.get("Date", ""))), message_id=str(message.get("Message-ID", "")).strip(),
        references=" ".join(str(message.get("References", "")).split()),
    )


def day_of(value: str) -> str:
    """The yyyy-MM-dd day of an e-mail Date header, or "" when it cannot be read.

    >>> day_of("Tue, 08 Dec 2026 14:03:00 -0300")
    '2026-12-08'
    """
    try:
        return parsedate_to_datetime(value).date().isoformat()
    except (TypeError, ValueError):
        return ""


def html_to_text(html: str) -> str:
    """The words of an HTML body, without its tags, styles or scripts."""
    without_code = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", html)
    with_breaks = re.sub(r"(?i)<(br|/p|/div|/li|/tr|/h\d)\b[^>]*>", "\n", without_code)
    return unescape(re.sub(r"<[^>]+>", " ", with_breaks))


def text_of(raw: bytes) -> str:
    """The readable text of a message, at most 3,000 characters, attachments left out."""
    message = cast(EmailMessage, message_from_bytes(raw, policy=policy.default))
    body = message.get_body(preferencelist=("plain", "html"))
    if body is None:
        return ""
    content = str(body.get_content())
    if body.get_content_subtype() == "html":
        content = html_to_text(content)
    lines = (" ".join(line.split()) for line in content.splitlines())
    return "\n".join(line for line in lines if line)[:MAX_TEXT]


def imap_day(day: date) -> str:
    """A day the way IMAP SEARCH takes it, in English whatever the system's language.

    >>> imap_day(date(2026, 11, 5))
    '05-Nov-2026'
    """
    return f"{day.day:02d}-{MONTHS[day.month - 1]}-{day.year}"


def fetched(data: list[object]) -> dict[str, bytes]:
    """The bytes of each message of an IMAP FETCH answer, by UID.

    Servers may give the UID before the bytes or right after them, so both places are read.
    """
    result: dict[str, bytes] = {}
    for index, item in enumerate(data):
        if not isinstance(item, tuple):
            continue
        after = data[index + 1] if index + 1 < len(data) and isinstance(data[index + 1], bytes) else b""
        found = re.search(rb"UID (\d+)", item[0]) or re.search(rb"UID (\d+)", cast(bytes, after))
        if found:
            result[found.group(1).decode()] = item[1]
    return result


class ImapServer:
    """A mailbox opened read-only, asked only for what the script needs."""

    def __init__(self, client: ImapClient) -> None:
        self.client = client

    def since(self, day: date) -> list[str]:
        """The UIDs of the messages that arrived on or after a day."""
        _, data = self.client.uid("SEARCH", None, "SINCE", imap_day(day))
        return cast(bytes, data[0] or b"").decode().split()

    def headers(self, uids: list[str]) -> dict[str, bytes]:
        """The header fields of messages, fetched in batches without opening them."""
        result: dict[str, bytes] = {}
        for start in range(0, len(uids), BATCH):
            _, data = self.client.uid("FETCH", ",".join(uids[start:start + BATCH]), HEADER_FIELDS)
            result.update(fetched(data))
        return result

    def message(self, uid: str) -> bytes:
        """One message, up to its first 200 KB, without marking it as read."""
        _, data = self.client.uid("FETCH", uid, WHOLE_MESSAGE)
        return fetched(data).get(uid, b"")


def jobs_by_header(header: Header, trackers: list[Tracker]) -> list[str]:
    """The jobs a message is about, judging by its sender and subject only."""
    domain = domain_of(header.address)
    folded = fold(f"{header.subject} {header.sender}")
    return [tracker.job_id for tracker in trackers if tracker.owns(domain) or tracker.names_in(folded)]


def report_of(header: Header, job_ids: list[str], text: str) -> dict[str, object]:
    """What the agent needs to read one message about the user's jobs."""
    return {
        "jobIds": job_ids, "uid": header.uid, "messageId": header.message_id, "references": header.references,
        "from": header.sender, "address": header.address, "subject": header.subject, "date": header.day,
        "text": text,
    }


def examine(header: Header, server: ImapServer, trackers: list[Tracker]) -> tuple[str, dict[str, object]] | None:
    """Where one message goes: "messages" with its text, "unmatched" with its header, or nowhere."""
    job_ids = jobs_by_header(header, trackers)
    if not job_ids and not is_listed(domain_of(header.address), ATS_DOMAINS):
        return None
    text = text_of(server.message(header.uid))
    job_ids = job_ids or [tracker.job_id for tracker in trackers if tracker.names_in(fold(text))]
    if job_ids:
        return "messages", report_of(header, job_ids, text)
    return "unmatched", {
        "from": header.sender, "address": header.address, "subject": header.subject, "date": header.day,
    }


def scan(
    server: ImapServer, trackers: list[Tracker], since: date, own_address: str, handled: set[str]
) -> dict[str, object]:
    """The messages since a day that are about the tracked jobs, leaving out the user's own and handled ones."""
    raw_headers = server.headers(server.since(since))
    headers = [parse_header(uid, raw) for uid, raw in raw_headers.items()]
    new = [header for header in headers if header.address != own_address and header.message_id not in handled]
    found: dict[str, list[dict[str, object]]] = {"messages": [], "unmatched": []}
    for header in new:
        result = examine(header, server, trackers)
        if result is not None:
            found[result[0]].append(result[1])
    already = sum(1 for header in headers if header.message_id in handled)
    return {"scanned": len(headers), "handled": already, **found}


def read_handled(folder: FollowupFolder) -> set[str]:
    """The Message-IDs of the messages earlier runs dealt with."""
    path = folder.root / HANDLED
    if not path.is_file():
        return set()
    return {line.strip() for line in path.read_text(encoding="utf-8").splitlines() if line.strip()}


def trackers_of(jobs: list[Job]) -> list[Tracker]:
    """What identifies mail about each job still waiting on a company."""
    return [Tracker.of(job, contacts_of(job)) for job in jobs if is_active(job)]


def connect(host: str, address: str, password: str, mailbox: str) -> ImapServer:
    """Signs in over TLS and opens a mailbox read-only."""
    context = ssl.create_default_context()
    client = imaplib.IMAP4_SSL(host, 993, ssl_context=context, timeout=30)
    try:
        client.login(address, password)
    except imaplib.IMAP4.error:
        raise FollowupError("The mail server refused the sign-in: check the app password") from None
    status, _ = client.select(f'"{mailbox}"', readonly=True)
    if status != "OK":
        raise FollowupError(f'Expected a mailbox named "{mailbox}" on the mail server')
    return ImapServer(cast(ImapClient, client))


Connector = Callable[[str, str, str, str], ImapServer]


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Find the e-mails about the user's job applications.")
    parser.add_argument("--jobs", required=True, help="The saved GET /jobs answer, inside the follow-up folder")
    parser.add_argument("--since", type=date.fromisoformat, default=date.today() - timedelta(days=DEFAULT_DAYS))
    parser.add_argument("--address", required=True, help="The user's Gmail address")
    parser.add_argument("--password-file", help="Path of the GMAIL_APP_PASSWORD Vault key file")
    parser.add_argument("--host", default="imap.gmail.com")
    parser.add_argument("--mailbox", default="INBOX")
    return parser.parse_args(argv)


def run(arguments: argparse.Namespace, folder: FollowupFolder, connector: Connector) -> dict[str, object]:
    """Reads the jobs, signs in and scans the mailbox."""
    trackers = trackers_of(read_jobs(folder.file(arguments.jobs)))
    address = require_address(arguments.address, "Gmail address")
    server = connector(arguments.host, address, read_password(arguments.password_file), arguments.mailbox)
    return scan(server, trackers, arguments.since, address.lower(), read_handled(folder))


def main(
    argv: list[str] | None = None, folder: FollowupFolder | None = None, connector: Connector = connect
) -> int:
    """Runs the scan and prints its JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    try:
        result = run(arguments, folder or FollowupFolder.from_environment(), connector)
    except (FollowupError, OSError, ValueError, imaplib.IMAP4.error) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
