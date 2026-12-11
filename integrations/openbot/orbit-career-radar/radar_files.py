"""The radar folder and the records it keeps."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import TypedDict

FOLDER_VARIABLE = "ORBIT_RADAR_DIR"
DEFAULT_FOLDER = Path.home() / "OpenBot" / "Shared" / "job-search" / "radar"
COUNTS = "counts.jsonl"
ROLES = "roles.json"


class RadarError(ValueError):
    """A message for the user about what is wrong."""


class Posting(TypedDict):
    id: str
    month: str
    header: str
    text: str


class Count(TypedDict):
    role: str
    where: str
    count: int
    day: str


class RadarFolder:
    """The folder that holds the fetched months, the search counts and the user's extra roles."""

    def __init__(self, root: Path) -> None:
        self.root = root

    @classmethod
    def from_environment(cls) -> RadarFolder:
        """The folder ORBIT_RADAR_DIR names, or the default one."""
        return cls(Path(os.environ.get(FOLDER_VARIABLE) or DEFAULT_FOLDER).expanduser())

    def month_file(self, month: str) -> Path:
        return self.root / "months" / f"{month}.json"

    def save_month(self, month: str, postings: list[Posting]) -> None:
        path = self.month_file(month)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(postings, ensure_ascii=False), encoding="utf-8")

    def months(self) -> dict[str, list[Posting]]:
        """Every fetched month's postings, oldest month first."""
        files = sorted((self.root / "months").glob("*.json"))
        return {path.stem: json.loads(path.read_text(encoding="utf-8")) for path in files}

    def extra_roles(self) -> dict[str, list[str]]:
        path = self.root / ROLES
        return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}

    def counts(self) -> list[Count]:
        path = self.root / COUNTS
        if not path.is_file():
            return []
        return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]

    def add_count(self, count: Count) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        with (self.root / COUNTS).open("a", encoding="utf-8") as log:
            log.write(json.dumps(count, ensure_ascii=False) + "\n")
