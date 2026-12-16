"""Keeps the log of the referral requests the agent sends on LinkedIn, and refuses what would break their rules.

Usage:
    python referral_log.py today
    python referral_log.py check --kind invite --job li-4100000001 --company "Acme Pagamentos" \
        --person "https://www.linkedin.com/in/ana-lima/" --text-file referrals/li-4100000001-ana-lima.txt
    python referral_log.py record --kind invite --job li-4100000001 --company "Acme Pagamentos" \
        --person "https://www.linkedin.com/in/ana-lima/"
    python referral_log.py record --kind message --job li-4100000001 --company "Acme Pagamentos" \
        --person "https://www.linkedin.com/in/ana-lima/" --text-file referrals/li-4100000001-ana-lima.txt
    python referral_log.py pending

`invite` is a connection request, with an optional note of up to 200 characters; `message` is the referral ask,
sent once the person is a connection. Paths are relative to the job-search folder (`~/OpenBot/Shared/job-search`
unless ORBIT_JOB_SEARCH_DIR names another), and the script refuses a path outside it. The log is `referrals.jsonl`
there, and `preferences.json`'s `referral` section may set `dailyInvites` and `dailyMessages` (10 each by default).

`check` and `record` refuse:
- more invites or messages in a day than the limits allow;
- a second invite to the same person, or a second message to them within 90 days;
- a second person at the same company within 60 days: one ask per company is enough, and more reads as spam;
- a text too close to one sent in the last 90 days, because a referral ask must be written for its person.

Prints one JSON line: `check` answers {"allowed": true, "left": n} or {"allowed": false, "reason": "..."},
`record` answers {"recorded": {...}}, `today` the day's counts, and `pending` the people invited who have not
been sent the ask yet. Exit code 2 with {"error": "..."} means wrong input or, for `record`, a refused action.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from pathlib import Path
from typing import TypedDict, cast
from urllib.parse import unquote, urlsplit

FOLDER_VARIABLE = "ORBIT_JOB_SEARCH_DIR"
DEFAULT_FOLDER = Path.home() / "OpenBot" / "Shared" / "job-search"
LOG = "referrals.jsonl"
PREFERENCES = "preferences.json"
KINDS = ("invite", "message")
LIMIT_NAMES = {"invite": "dailyInvites", "message": "dailyMessages"}
DEFAULT_LIMIT = 10
MAX_TEXT = {"invite": 200, "message": 1000}
PERSON_MEMORY_DAYS = {"invite": 36500, "message": 90}
COMPANY_MEMORY_DAYS = 60
TEXT_MEMORY_DAYS = 90
SIMILARITY = 0.9
JOB_ID = re.compile(r"[a-z]{2,10}-[a-z0-9-]{1,80}")
PROFILE_LINK = re.compile(r"https://([a-z]{2,3}\.|www\.)?linkedin\.com/in/[^/?#\s]+/?(\?\S*)?")


class ReferralError(Exception):
    """An action the script refuses, with the value that broke the rule."""


class Entry(TypedDict, total=False):
    """One line of referrals.jsonl. `day` is the day the action happened, as yyyy-MM-dd."""

    kind: str
    jobId: str
    company: str
    person: str
    day: str
    at: str
    text: str


class SearchFolder:
    """The one folder the script reads and writes.

    The arguments come from an agent, so a wrong or crafted path must not reach any other file.
    """

    def __init__(self, root: Path) -> None:
        self.root = root.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> SearchFolder:
        """The folder named by ORBIT_JOB_SEARCH_DIR, or the shared OpenBot job-search folder."""
        return cls(Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER))

    def file(self, argument: str) -> Path:
        """The path an argument names, which must stay inside the folder."""
        path = (self.root / Path(argument).expanduser()).resolve()
        if not path.is_relative_to(self.root):
            raise ReferralError(f'Expected a path inside "{self.root}", received "{argument}"')
        return path

    def entries(self) -> list[Entry]:
        """Every action recorded, oldest first; none when the log does not exist yet."""
        log = self.root / LOG
        if not log.is_file():
            return []
        lines = log.read_text(encoding="utf-8").splitlines()
        return [cast(Entry, json.loads(line)) for line in lines if line.strip()]

    def append(self, entry: Entry) -> None:
        """Adds one action to the end of the log."""
        with (self.root / LOG).open("a", encoding="utf-8") as log:
            log.write(json.dumps(entry, ensure_ascii=False) + "\n")

    def limits(self) -> dict[str, int]:
        """The daily limits of preferences.json's `referral` section, or the defaults."""
        path = self.root / PREFERENCES
        chosen = json.loads(path.read_text(encoding="utf-8")).get("referral", {}) if path.is_file() else {}
        return {kind: int(chosen.get(LIMIT_NAMES[kind], DEFAULT_LIMIT)) for kind in KINDS}


def days_before(day: str, days: int) -> str:
    """The day a number of days before another, both as yyyy-MM-dd.

    >>> days_before("2026-12-16", 60)
    '2026-10-17'
    """
    return (date.fromisoformat(day) - timedelta(days=days)).isoformat()


def person_key(link: str) -> str:
    """One key per LinkedIn member, whatever shape their profile link has.

    >>> person_key("https://br.linkedin.com/in/Ana-Lima%C3%A9/?originalSubdomain=br")
    'ana-limaé'
    """
    return unquote(urlsplit(link).path).rstrip("/").rsplit("/", 1)[-1].casefold()


def company_key(name: str) -> str:
    """The company as compared: case, accents, spacing and punctuation do not count.

    >>> company_key("Grupo Boticário S.A.")
    'grupoboticariosa'
    """
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]", "", plain.casefold())


def text_key(text: str) -> str:
    """The text as compared: case and spacing do not count."""
    return " ".join(text.casefold().split())


def similar(first: str, second: str) -> bool:
    """Whether two texts are nearly the same, as a template with only the name changed is.

    >>> similar("oi ana, vi a vaga de .net na acme", "oi rui, vi a vaga de .net na acme")
    True
    """
    return SequenceMatcher(None, first, second).ratio() >= SIMILARITY


def require_job(value: str | None) -> str:
    """The id of a job tracked in Orbit, such as li-4100000001 or gupy-13002296."""
    if not value or not JOB_ID.fullmatch(value):
        raise ReferralError(f'Expected --job to be an Orbit job id like li-4100000001, received "{value}"')
    return value


def require_company(value: str | None) -> str:
    """The hiring company's name, which must hold at least one letter or digit."""
    name = " ".join((value or "").split())
    if not company_key(name) or len(name) > 80:
        raise ReferralError(f'Expected --company of 1-80 characters with a letter or digit, received "{value}"')
    return name


def require_person(value: str | None) -> str:
    """A LinkedIn profile link, the only way a person is named in the log."""
    link = (value or "").strip()
    if not PROFILE_LINK.fullmatch(link):
        raise ReferralError(
            f'Expected --person to be a LinkedIn profile link like https://www.linkedin.com/in/ana-lima/, '
            f'received "{value}"'
        )
    return link


def read_text(folder: SearchFolder, argument: str | None, kind: str, required: bool) -> str:
    """The exact note or message, from a UTF-8 file in the folder; a message must have one to be recorded."""
    if not argument:
        if required:
            raise ReferralError(f"Expected --text-file with the {kind}'s exact text")
        return ""
    text = folder.file(argument).read_text(encoding="utf-8").strip()
    if not text or len(text) > MAX_TEXT[kind]:
        raise ReferralError(f"Expected a {kind} text of 1-{MAX_TEXT[kind]} characters, received {len(text)}")
    return text


def build_entry(arguments: argparse.Namespace, folder: SearchFolder, now: datetime) -> Entry:
    """The log line an invite or a message would add."""
    if arguments.kind not in KINDS:
        raise ReferralError(f'Expected --kind, one of {", ".join(KINDS)}, received "{arguments.kind}"')
    text_required = arguments.kind == "message" and arguments.command == "record"
    entry = Entry(
        kind=arguments.kind, jobId=require_job(arguments.job), company=require_company(arguments.company),
        person=require_person(arguments.person), day=now.date().isoformat(), at=now.isoformat(timespec="seconds"),
    )
    text = read_text(folder, arguments.text_file, arguments.kind, text_required)
    return Entry(**entry, text=text) if text else entry


def over_limit(entry: Entry, history: list[Entry], limit: int) -> str | None:
    """Why the day's limit for this kind of action is already reached, if it is."""
    done = sum(1 for previous in history if previous["kind"] == entry["kind"] and previous["day"] == entry["day"])
    if done < limit:
        return None
    return f"Daily limit reached: {done} of {limit} {entry['kind']}s on {entry['day']}"


def repeated_person(entry: Entry, history: list[Entry]) -> str | None:
    """Why this person already got this kind of action recently, if they did."""
    since = days_before(entry["day"], PERSON_MEMORY_DAYS[entry["kind"]])
    key = person_key(entry["person"])
    same = (done for done in history if done["kind"] == entry["kind"] and done["day"] >= since)
    previous = next((done for done in same if person_key(done["person"]) == key), None)
    if previous is None:
        return None
    return f'Already sent the {entry["kind"]} to "{entry["person"]}" on {previous["day"]}'


def other_person_at_company(entry: Entry, history: list[Entry]) -> str | None:
    """Why someone else at this company was already asked recently, if they were."""
    since = days_before(entry["day"], COMPANY_MEMORY_DAYS)
    company, person = company_key(entry["company"]), person_key(entry["person"])
    recent = (done for done in history if done["day"] >= since and company_key(done["company"]) == company)
    previous = next((done for done in recent if person_key(done["person"]) != person), None)
    if previous is None:
        return None
    return (
        f'Already asked "{previous["person"]}" at {previous["company"]} on {previous["day"]}: '
        f"one person per company"
    )


def repeated_text(entry: Entry, history: list[Entry]) -> str | None:
    """Why this text is too close to one sent recently, if it is."""
    if not entry.get("text"):
        return None
    since = days_before(entry["day"], TEXT_MEMORY_DAYS)
    text = text_key(entry["text"])
    recent = (done for done in history if done["day"] >= since and done.get("text"))
    previous = next((done for done in recent if similar(text_key(done["text"]), text)), None)
    if previous is None:
        return None
    return (
        f'Expected a text written for this person, but it repeats the one sent to "{previous["person"]}" '
        f'on {previous["day"]}'
    )


def refusal(entry: Entry, history: list[Entry], limits: dict[str, int]) -> str | None:
    """Why an invite or a message must not go out, or None when it may."""
    return (
        over_limit(entry, history, limits[entry["kind"]])
        or repeated_person(entry, history)
        or other_person_at_company(entry, history)
        or repeated_text(entry, history)
    )


def done_today(history: list[Entry], day: str) -> dict[str, int]:
    """How many invites and messages went out on a day."""
    return {kind: sum(1 for entry in history if entry["kind"] == kind and entry["day"] == day) for kind in KINDS}


def check(arguments: argparse.Namespace, folder: SearchFolder, now: datetime) -> dict[str, object]:
    """Whether an invite or a message may go out, without recording it."""
    entry = build_entry(arguments, folder, now)
    history, limits = folder.entries(), folder.limits()
    reason = refusal(entry, history, limits)
    if reason is not None:
        return {"allowed": False, "reason": reason}
    return {"allowed": True, "left": limits[entry["kind"]] - done_today(history, entry["day"])[entry["kind"]]}


def record(arguments: argparse.Namespace, folder: SearchFolder, now: datetime) -> dict[str, object]:
    """Adds an invite or a message that LinkedIn confirmed, unless a rule refuses it."""
    entry = build_entry(arguments, folder, now)
    reason = refusal(entry, folder.entries(), folder.limits())
    if reason is not None:
        raise ReferralError(reason)
    folder.append(entry)
    return {"recorded": {key: value for key, value in entry.items() if key != "text"}}


def today(arguments: argparse.Namespace, folder: SearchFolder, now: datetime) -> dict[str, object]:
    """What went out today and what the limits leave."""
    day, limits = now.date().isoformat(), folder.limits()
    done = done_today(folder.entries(), day)
    return {"day": day, "done": done, "left": {kind: max(0, limits[kind] - done[kind]) for kind in KINDS}}


def pending(arguments: argparse.Namespace, folder: SearchFolder, now: datetime) -> dict[str, object]:
    """The people invited who have not been sent the referral ask yet, oldest invite first."""
    history = folder.entries()
    asked = {person_key(entry["person"]) for entry in history if entry["kind"] == "message"}
    invited = [entry for entry in history if entry["kind"] == "invite" and person_key(entry["person"]) not in asked]
    fields = ("person", "company", "jobId", "day")
    return {"pending": [{field: entry[field] for field in fields} for entry in invited]}


COMMANDS = {"check": check, "record": record, "today": today, "pending": pending}


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    """The command line of the script."""
    parser = argparse.ArgumentParser(description="Log the referral requests sent on LinkedIn and enforce their rules.")
    parser.add_argument("command", choices=tuple(COMMANDS))
    parser.add_argument("--kind", help=f"One of {', '.join(KINDS)}")
    parser.add_argument("--job", help="The Orbit id of the job the referral is for")
    parser.add_argument("--company", help="The hiring company's name")
    parser.add_argument("--person", help="The person's LinkedIn profile link")
    parser.add_argument("--text-file", help="The exact note or message, in a UTF-8 file inside the folder")
    return parser.parse_args(argv)


def main(argv: list[str], folder: SearchFolder, now: datetime) -> int:
    """Runs one command and prints its JSON line; returns the exit code.

    >>> main(["today"], SearchFolder.from_environment(), datetime.now().astimezone())  # doctest: +SKIP
    """
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    arguments = parse_arguments(argv)
    try:
        result = COMMANDS[arguments.command](arguments, folder, now)
    except (ReferralError, OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:], SearchFolder.from_environment(), datetime.now().astimezone()))
