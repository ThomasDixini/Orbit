"""What the follow-up scripts share: the folder they may touch, the jobs Orbit returned, and the log of sent mail.

The folder is `~/OpenBot/Shared/job-search/followup` unless ORBIT_FOLLOWUP_DIR names another.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import TypedDict, cast

FOLDER_VARIABLE = "ORBIT_FOLLOWUP_DIR"
DEFAULT_FOLDER = Path.home() / "OpenBot" / "Shared" / "job-search" / "followup"
SENT_LOG = "sent-log.jsonl"
ACTIVE_STATUSES = ("applied", "inReview", "interview", "offer")
# Bounded on purpose: an address has at most 64 characters before the @ and 63 per domain label, and unbounded
# runs made the search quadratic on long text without an @.
EMAIL_ADDRESS = re.compile(r"[^@\s<>,;:\"()\[\]]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,10}[A-Za-z]{2,24}")


class FollowupError(Exception):
    """Something the scripts refuse, with the value that broke the rule."""


class StatusChange(TypedDict):
    """One move of a job, as GET /jobs returns it."""

    status: str
    on: str


class Job(TypedDict, total=False):
    """The fields of a job of GET /jobs that following it up needs."""

    id: str
    title: str
    company: str
    url: str | None
    notes: str
    status: str
    statusChanges: list[StatusChange]


class SentEntry(TypedDict, total=False):
    """One line of sent-log.jsonl."""

    jobId: str
    kind: str
    to: str
    subject: str
    messageId: str
    inReplyTo: str
    day: str
    sentAt: str


class FollowupFolder:
    """The one folder the scripts read and write.

    The arguments come from an agent, so a wrong or crafted path must not reach any other file.
    """

    def __init__(self, root: Path) -> None:
        self.root = root.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> FollowupFolder:
        """The folder named by ORBIT_FOLLOWUP_DIR, or the shared OpenBot follow-up folder."""
        return cls(Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER))

    def file(self, argument: str) -> Path:
        """The path an argument names, which must stay inside the folder.

        >>> FollowupFolder(Path("followup")).file("../../resume/base-resume.json")  # doctest: +ELLIPSIS
        Traceback (most recent call last):
        followup_files.FollowupError: Expected a path inside ...
        """
        path = (self.root / Path(argument).expanduser()).resolve()
        if not path.is_relative_to(self.root):
            raise FollowupError(f'Expected a path inside "{self.root}", received "{argument}"')
        return path


class SentLog:
    """sent-log.jsonl: every follow-up and reply sent, one JSON line each, only ever appended to."""

    def __init__(self, folder: FollowupFolder) -> None:
        self.path = folder.root / SENT_LOG

    def entries(self) -> list[SentEntry]:
        """Everything sent, oldest first; nothing when the log does not exist yet."""
        if not self.path.is_file():
            return []
        lines = self.path.read_text(encoding="utf-8").splitlines()
        return [cast(SentEntry, json.loads(line)) for line in lines if line.strip()]

    def append(self, entry: SentEntry) -> None:
        """Adds one sent message to the end of the log."""
        with self.path.open("a", encoding="utf-8") as log:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")


def read_jobs(path: Path) -> list[Job]:
    """The jobs of a saved GET /jobs answer."""
    jobs = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(jobs, list):
        raise FollowupError(
            f'Expected "{path.name}" to hold the JSON list GET /jobs answers, received {type(jobs).__name__}'
        )
    return cast(list[Job], jobs)


def is_active(job: Job) -> bool:
    """Whether a job is still waiting on the company: applied and not yet rejected."""
    return job.get("status") in ACTIVE_STATUSES


def contacts_of(job: Job) -> list[str]:
    """The e-mail addresses written in a job's notes, first one first.

    >>> contacts_of({"notes": "Candidatura enviada por e-mail para vagas@acme.com.br. Contato: Ana <ana@acme.com.br>"})
    ['vagas@acme.com.br', 'ana@acme.com.br']
    """
    found = [address.rstrip(".").lower() for address in EMAIL_ADDRESS.findall(job.get("notes") or "")]
    return list(dict.fromkeys(found))


def require_address(value: str | None, role: str) -> str:
    """An e-mail address, alone: no name, no list, no line break.

    >>> require_address(" vagas@acme.com.br ", "recipient")
    'vagas@acme.com.br'
    """
    address = (value or "").strip()
    if not EMAIL_ADDRESS.fullmatch(address):
        raise FollowupError(
            f'Expected the {role} to be one e-mail address such as name@company.com, received "{value}"'
        )
    return address


def read_password(path_argument: str | None) -> str:
    """The Gmail app password from the Vault key file, without the spaces Google shows it with."""
    if not path_argument:
        raise FollowupError("Expected --password-file with the path of the GMAIL_APP_PASSWORD key file")
    password = "".join(Path(path_argument).expanduser().read_text(encoding="utf-8").split())
    if not password:
        raise FollowupError(f'Expected an app password in "{path_argument}", received an empty file')
    return password
