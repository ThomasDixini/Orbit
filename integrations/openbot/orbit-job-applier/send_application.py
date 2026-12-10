"""Sends one job application by e-mail: a short message with the job's reviewed resume PDF attached.

Usage:
    python send_application.py --job-id li-4100000001 --to vagas@acme.test \
        --subject "Candidatura: Desenvolvedor .NET - Ana Lima" --body-file mail/li-4100000001.txt \
        --attachment "out/Ana Lima - Acme - li-4100000001.pdf" \
        --from-address ana@example.com --from-name "Ana Lima" --password-file "<Vault key file>"

The body, the attachment and the log are inside the resume folder (`~/OpenBot/Shared/resume` unless
ORBIT_RESUME_DIR names another), and the script refuses a path outside it. The attachment must be a PDF in
`out/`. Each job is sent once: `sent-log.jsonl` in the resume folder remembers it, and a job id already
there is refused. `--dry-run` checks everything and prints what would be sent, without connecting.

Prints one JSON line: {"sent": {...}}, {"checked": {...}} for a dry run, or {"error": "..."} with exit code 2.
The password is read from the file and never printed.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import smtplib
import ssl
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from pathlib import Path

RESUME_FOLDER_VARIABLE = "ORBIT_RESUME_DIR"
DEFAULT_RESUME_FOLDER = Path.home() / "OpenBot" / "Shared" / "resume"
SENT_LOG = "sent-log.jsonl"
EMAIL_ADDRESS = re.compile(r"[^@\s<>,;:\"()\[\]]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
JOB_ID = re.compile(r"[A-Za-z0-9-]{1,64}")
MAX_SUBJECT = 200
MAX_BODY = 10_000
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024


class ApplicationError(Exception):
    """An application the script refuses to send, with the value that broke the rule."""


class ResumeFolder:
    """The one folder the script reads and writes, like the resume tailor's.

    The arguments come from an agent, so a wrong or crafted path must not reach any other file. Each skill
    folder is installed on its own, so this guard is not shared with the tailor's.
    """

    def __init__(self, root: Path) -> None:
        self.root = root.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> ResumeFolder:
        """The folder named by ORBIT_RESUME_DIR, or the shared OpenBot resume folder."""
        return cls(Path(os.environ.get(RESUME_FOLDER_VARIABLE) or DEFAULT_RESUME_FOLDER))

    def file(self, argument: str) -> Path:
        """The path an argument names, which must stay inside the folder.

        >>> ResumeFolder(Path("resume")).file("../secrets.txt")  # doctest: +ELLIPSIS
        Traceback (most recent call last):
        send_application.ApplicationError: Expected a path inside ...
        """
        path = (self.root / Path(argument).expanduser()).resolve()
        if not path.is_relative_to(self.root):
            raise ApplicationError(f'Expected a path inside "{self.root}", received "{argument}"')
        return path


@dataclass(frozen=True)
class Application:
    """One e-mail application, checked and ready to send."""

    job_id: str
    to: str
    subject: str
    body: str
    attachment: Path
    from_address: str
    from_name: str


def require_address(value: str, role: str) -> str:
    """An e-mail address, alone: no name, no list, no line break.

    >>> require_address("vagas@acme.com.br", "recipient")
    'vagas@acme.com.br'
    """
    address = value.strip()
    if not EMAIL_ADDRESS.fullmatch(address):
        raise ApplicationError(
            f'Expected the {role} to be one e-mail address such as name@company.com, received "{value}"'
        )
    return address


def require_subject(value: str) -> str:
    """A one-line subject of 1 to 200 characters.

    >>> require_subject(" Candidatura: Dev .NET ")
    'Candidatura: Dev .NET'
    """
    subject = value.strip()
    if not subject or len(subject) > MAX_SUBJECT or "\n" in subject or "\r" in subject:
        raise ApplicationError(f"Expected a one-line subject of 1-{MAX_SUBJECT} characters, received {subject!r}")
    return subject


def require_job_id(value: str) -> str:
    """An Orbit job id: letters, digits and dashes.

    >>> require_job_id("gh-8955474002")
    'gh-8955474002'
    """
    if not JOB_ID.fullmatch(value):
        raise ApplicationError(f'Expected the job id to be 1-64 letters, digits or dashes, received "{value}"')
    return value


def read_body(path: Path) -> str:
    """The message text, from a UTF-8 file of at most 10,000 characters."""
    body = path.read_text(encoding="utf-8").strip()
    if not body or len(body) > MAX_BODY:
        raise ApplicationError(f"Expected a message of 1-{MAX_BODY} characters in {path}, received {len(body)}")
    return body + "\n"


def require_resume_pdf(folder: ResumeFolder, argument: str) -> Path:
    """The job's reviewed resume: a PDF of at most 10 MB in the resume folder's `out/`."""
    path = folder.file(argument)
    if path.suffix.lower() != ".pdf" or path.parent != folder.root / "out":
        raise ApplicationError(f'Expected the attachment to be a PDF in "{folder.root / "out"}", received "{argument}"')
    if not path.is_file():
        raise ApplicationError(
            f'Expected the resume PDF to exist, received "{argument}". Export it from the .docx first'
        )
    if path.stat().st_size > MAX_ATTACHMENT_BYTES:
        raise ApplicationError(f"Expected a PDF of at most 10 MB, received {path.stat().st_size} bytes")
    return path


def read_application(arguments: argparse.Namespace, folder: ResumeFolder) -> Application:
    """Checks every argument and gives back the application to send."""
    return Application(
        job_id=require_job_id(arguments.job_id),
        to=require_address(arguments.to, "recipient"),
        subject=require_subject(arguments.subject),
        body=read_body(folder.file(arguments.body_file)),
        attachment=require_resume_pdf(folder, arguments.attachment),
        from_address=require_address(arguments.from_address, "sender"),
        from_name=arguments.from_name.strip(),
    )


def build_message(application: Application, now: datetime) -> EmailMessage:
    """The e-mail: plain text in UTF-8 with the PDF attached under its own name."""
    message = EmailMessage()
    message["From"] = formataddr((application.from_name, application.from_address))
    message["To"] = application.to
    message["Subject"] = application.subject
    message["Date"] = formatdate(now.timestamp(), localtime=True)
    message["Message-ID"] = make_msgid(domain=application.from_address.split("@")[1])
    message.set_content(application.body)
    message.add_attachment(
        application.attachment.read_bytes(), maintype="application", subtype="pdf",
        filename=application.attachment.name,
    )
    return message


class SentLog:
    """The jobs already applied to by e-mail, one JSON line each, so a retry never sends twice."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def has(self, job_id: str) -> bool:
        """Whether an application for this job was already sent."""
        if not self.path.is_file():
            return False
        lines = self.path.read_text(encoding="utf-8").splitlines()
        return any(json.loads(line).get("jobId") == job_id for line in lines if line.strip())

    def record(self, entry: dict[str, str]) -> None:
        """Adds one sent application to the log."""
        with self.path.open("a", encoding="utf-8") as log:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")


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


def read_password(path_argument: str | None) -> str:
    """The app password from the Vault key file, without the spaces Google shows it with."""
    if not path_argument:
        raise ApplicationError("Expected --password-file with the path of the GMAIL_APP_PASSWORD key file")
    password = "".join(Path(path_argument).expanduser().read_text(encoding="utf-8").split())
    if not password:
        raise ApplicationError(f'Expected an app password in "{path_argument}", received an empty file')
    return password


def summary(application: Application, message: EmailMessage) -> dict[str, str]:
    """What the report and the log say about one application."""
    return {
        "jobId": application.job_id, "to": application.to, "subject": application.subject,
        "attachment": application.attachment.name, "messageId": str(message["Message-ID"]),
    }


def send(
    application: Application, folder: ResumeFolder, mailer: Mailer, password: str, now: datetime
) -> dict[str, str]:
    """Sends one application unless the log shows it was sent, then logs it."""
    log = SentLog(folder.root / SENT_LOG)
    if log.has(application.job_id):
        raise ApplicationError(
            f'Expected a job not applied to by e-mail yet, but "{application.job_id}" is in {SENT_LOG}'
        )
    message = build_message(application, now)
    try:
        mailer.send(message, application.from_address, password)
    except smtplib.SMTPAuthenticationError as error:
        raise ApplicationError(
            f"The mail server refused the sign-in ({error.smtp_code}): check the app password"
        ) from None
    except (smtplib.SMTPException, OSError) as error:
        raise ApplicationError(f"Could not send: {type(error).__name__}: {error}") from None
    entry = {**summary(application, message), "sentAt": now.isoformat(timespec="seconds")}
    log.record(entry)
    return entry


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Send one job application by e-mail with its resume PDF.")
    for option in ("--job-id", "--to", "--subject", "--body-file", "--attachment", "--from-address", "--from-name"):
        parser.add_argument(option, required=True)
    parser.add_argument("--password-file", help="Path of the GMAIL_APP_PASSWORD Vault key file")
    parser.add_argument("--smtp-host", default="smtp.gmail.com")
    parser.add_argument("--smtp-port", type=int, default=465)
    parser.add_argument("--dry-run", action="store_true", help="Check and show the application without sending")
    return parser.parse_args(argv)


def run(arguments: argparse.Namespace, folder: ResumeFolder, mailer: Mailer | None) -> dict[str, object]:
    """Checks the application, and sends it unless this is a dry run."""
    application = read_application(arguments, folder)
    now = datetime.now(timezone.utc).astimezone()
    if arguments.dry_run:
        already_sent = SentLog(folder.root / SENT_LOG).has(application.job_id)
        return {"checked": {**summary(application, build_message(application, now)), "alreadySent": already_sent}}
    password = read_password(arguments.password_file)
    chosen = mailer or Mailer(arguments.smtp_host, arguments.smtp_port)
    return {"sent": send(application, folder, chosen, password, now)}


def main(argv: list[str] | None = None, folder: ResumeFolder | None = None, mailer: Mailer | None = None) -> int:
    """Runs the script and prints its one JSON line; returns the exit code."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(sys.argv[1:] if argv is None else argv)
    try:
        result = run(arguments, folder or ResumeFolder.from_environment(), mailer)
    except (ApplicationError, OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
