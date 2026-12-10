"""Sends one approved e-mail about an application: a reply to the company, or a follow-up when it went quiet.

Usage:
    python send_reply.py --job-id gh-8955474002 --kind reply --to recrutamento@acme.com.br \
        --subject "Re: Entrevista - Desenvolvedor .NET" --body-file mail/gh-8955474002-1.txt \
        --in-reply-to "<abc123@acme.com.br>" --references "<abc123@acme.com.br>" \
        --from-address "<contact.email>" --from-name "<name>" --password-file "<GMAIL_APP_PASSWORD key file>"
    python send_reply.py --job-id gh-8955474002 --kind followUp --to vagas@acme.com.br \
        --subject "Candidatura: Desenvolvedor .NET - acompanhamento" --body-file mail/gh-8955474002-2.txt \
        --from-address "<contact.email>" --from-name "<name>" --password-file "<key file>" --dry-run

The body is a UTF-8 file in the follow-up folder (`~/OpenBot/Shared/job-search/followup` unless
ORBIT_FOLLOWUP_DIR names another), and the script refuses a path outside it. A reply keeps the company's thread
with In-Reply-To and References. `sent-log.jsonl` in the folder remembers every message, and the script refuses:
- a second reply to the same message;
- a follow-up sooner than `--min-days` (7) after the last one for the job, or past `--max-follow-ups` (2).
`--dry-run` checks everything and prints what would be sent, without connecting.

Prints one JSON line: {"sent": {...}}, {"checked": {...}}, or {"error": "..."} with exit code 2. The password is
never printed.
"""

from __future__ import annotations

import argparse
import json
import re
import smtplib
import ssl
import sys
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from pathlib import Path

from followup_files import FollowupError, FollowupFolder, SentEntry, SentLog, read_password, require_address

KINDS = ("reply", "followUp")
MESSAGE_ID = re.compile(r"<[^<>\s@]+@[^<>\s]+>")
JOB_ID = re.compile(r"[A-Za-z0-9-]{1,64}")
MAX_SUBJECT = 200
MAX_BODY = 5000


@dataclass(frozen=True)
class Outgoing:
    """One checked message, ready to send."""

    job_id: str
    kind: str
    to: str
    subject: str
    body: str
    in_reply_to: str
    references: str
    from_address: str
    from_name: str


def require_job_id(value: str) -> str:
    """An Orbit job id: letters, digits and dashes.

    >>> require_job_id("gupy-1234")
    'gupy-1234'
    """
    if not JOB_ID.fullmatch(value):
        raise FollowupError(f'Expected the job id to be 1-64 letters, digits or dashes, received "{value}"')
    return value


def require_subject(value: str) -> str:
    """A one-line subject of 1 to 200 characters."""
    subject = value.strip()
    if not subject or len(subject) > MAX_SUBJECT or "\n" in subject or "\r" in subject:
        raise FollowupError(f"Expected a one-line subject of 1-{MAX_SUBJECT} characters, received {subject!r}")
    return subject


def require_message_ids(value: str | None, option: str) -> str:
    """Message-IDs as e-mail headers hold them: `<id@host>`, separated by spaces.

    >>> require_message_ids("<a@x.com>  <b@y.com>", "--references")
    '<a@x.com> <b@y.com>'
    """
    ids = (value or "").split()
    if not all(MESSAGE_ID.fullmatch(one) for one in ids):
        raise FollowupError(f'Expected {option} as Message-IDs such as <abc@mail.company.com>, received "{value}"')
    return " ".join(ids)


def read_body(path: Path) -> str:
    """The message text, from a UTF-8 file of at most 5,000 characters."""
    body = path.read_text(encoding="utf-8").strip()
    if not body or len(body) > MAX_BODY:
        raise FollowupError(f"Expected a message of 1-{MAX_BODY} characters in {path.name}, received {len(body)}")
    return body + "\n"


def read_outgoing(arguments: argparse.Namespace, folder: FollowupFolder) -> Outgoing:
    """Checks every argument and gives back the message to send."""
    in_reply_to = require_message_ids(arguments.in_reply_to, "--in-reply-to")
    if arguments.kind == "reply" and len(in_reply_to.split()) != 1:
        raise FollowupError("Expected --in-reply-to with the one Message-ID of the e-mail the reply answers")
    return Outgoing(
        job_id=require_job_id(arguments.job_id), kind=arguments.kind,
        to=require_address(arguments.to, "recipient"), subject=require_subject(arguments.subject),
        body=read_body(folder.file(arguments.body_file)), in_reply_to=in_reply_to,
        references=require_message_ids(arguments.references, "--references"),
        from_address=require_address(arguments.from_address, "sender"), from_name=arguments.from_name.strip(),
    )


def refusal(outgoing: Outgoing, sent: list[SentEntry], today: date, arguments: argparse.Namespace) -> str | None:
    """Why the message must not go out, or None when it may."""
    if outgoing.kind == "reply":
        if any(entry.get("inReplyTo") == outgoing.in_reply_to for entry in sent):
            return f"Already replied to {outgoing.in_reply_to}"
        return None
    days = sorted(e["day"] for e in sent if e.get("jobId") == outgoing.job_id and e.get("kind") == "followUp")
    if len(days) >= arguments.max_follow_ups:
        return (
            f'Expected at most {arguments.max_follow_ups} follow-ups for "{outgoing.job_id}", '
            f"and {len(days)} were sent"
        )
    if days and date.fromisoformat(days[-1]) > today - timedelta(days=arguments.min_days):
        return (
            f'Expected {arguments.min_days} days between follow-ups, but the last one for "{outgoing.job_id}" '
            f"was on {days[-1]}"
        )
    return None


def build_message(outgoing: Outgoing, now: datetime) -> EmailMessage:
    """The e-mail: plain text in UTF-8, threaded under the company's message when it is a reply."""
    message = EmailMessage()
    message["From"] = formataddr((outgoing.from_name, outgoing.from_address))
    message["To"] = outgoing.to
    message["Subject"] = outgoing.subject
    message["Date"] = formatdate(now.timestamp(), localtime=True)
    message["Message-ID"] = make_msgid(domain=outgoing.from_address.split("@")[1])
    if outgoing.in_reply_to:
        message["In-Reply-To"] = outgoing.in_reply_to
        message["References"] = " ".join(dict.fromkeys(f"{outgoing.references} {outgoing.in_reply_to}".split()))
    message.set_content(outgoing.body)
    return message


class Mailer:
    """Sends through an SMTP server over TLS; Gmail by default. Tests replace it with a fake."""

    def __init__(self, host: str = "smtp.gmail.com", port: int = 465) -> None:
        self.host = host
        self.port = port

    def send(self, message: EmailMessage, address: str, password: str) -> None:
        """Signs in as the sender and sends the message."""
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(self.host, self.port, context=context, timeout=30) as server:
            server.login(address, password)
            server.send_message(message)


def entry_of(outgoing: Outgoing, message: EmailMessage, now: datetime) -> SentEntry:
    """What the log and the report keep of one message."""
    return SentEntry(
        jobId=outgoing.job_id, kind=outgoing.kind, to=outgoing.to, subject=outgoing.subject,
        messageId=str(message["Message-ID"]), inReplyTo=outgoing.in_reply_to, day=now.date().isoformat(),
        sentAt=now.isoformat(timespec="seconds"),
    )


def deliver(mailer: Mailer, message: EmailMessage, address: str, password: str) -> None:
    """Sends, turning the mail server's refusals into plain explanations."""
    try:
        mailer.send(message, address, password)
    except smtplib.SMTPAuthenticationError as error:
        raise FollowupError(
            f"The mail server refused the sign-in ({error.smtp_code}): check the app password"
        ) from None
    except (smtplib.SMTPException, OSError) as error:
        raise FollowupError(f"Could not send: {type(error).__name__}: {error}") from None


def run(
    arguments: argparse.Namespace, folder: FollowupFolder, mailer: Mailer | None, now: datetime
) -> dict[str, object]:
    """Checks the message, and sends and logs it unless this is a dry run."""
    outgoing = read_outgoing(arguments, folder)
    log = SentLog(folder)
    reason = refusal(outgoing, log.entries(), now.date(), arguments)
    message = build_message(outgoing, now)
    if arguments.dry_run:
        return {"checked": {**entry_of(outgoing, message, now), "refused": reason or ""}}
    if reason is not None:
        raise FollowupError(reason)
    password = read_password(arguments.password_file)
    deliver(mailer or Mailer(arguments.smtp_host, arguments.smtp_port), message, outgoing.from_address, password)
    entry = entry_of(outgoing, message, now)
    log.append(entry)
    return {"sent": entry}


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Send one approved e-mail about a job application.")
    for option in ("--job-id", "--to", "--subject", "--body-file", "--from-address", "--from-name"):
        parser.add_argument(option, required=True)
    parser.add_argument("--kind", required=True, choices=KINDS)
    parser.add_argument("--in-reply-to", default="", help="Message-ID of the company's e-mail a reply answers")
    parser.add_argument("--references", default="", help="The References header of that e-mail")
    parser.add_argument("--password-file", help="Path of the GMAIL_APP_PASSWORD Vault key file")
    parser.add_argument("--min-days", type=int, default=7, help="Days between follow-ups of one job")
    parser.add_argument("--max-follow-ups", type=int, default=2, help="Follow-ups per job")
    parser.add_argument("--smtp-host", default="smtp.gmail.com")
    parser.add_argument("--smtp-port", type=int, default=465)
    parser.add_argument("--dry-run", action="store_true", help="Check and show the message without sending")
    return parser.parse_args(argv)


def main(
    argv: list[str] | None = None, folder: FollowupFolder | None = None, mailer: Mailer | None = None,
    now: datetime | None = None,
) -> int:
    """Runs the script and prints its one JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    moment = now or datetime.now(timezone.utc).astimezone()
    try:
        result = run(arguments, folder or FollowupFolder.from_environment(), mailer, moment)
    except (FollowupError, OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
