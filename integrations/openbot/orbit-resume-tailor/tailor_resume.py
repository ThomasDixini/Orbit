"""Builds one tailored .docx resume for one job.

Usage:
    python tailor_resume.py --base base-resume.json --template template.docx \
        --tailoring tailored/li-4100000001.json --out-dir out

Every path is relative to the resume folder, `~/OpenBot/Shared/resume` unless the ORBIT_RESUME_DIR
environment variable names another one; an absolute path is accepted only inside that folder.

Prints one JSON line: the output path, or the rule the tailoring broke (exit code 2).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

from resume_content import TailoringError, load_base, load_tailoring, tailor
from resume_docx import DocxTemplate

UNSAFE_FILE_CHARACTERS = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')
RESUME_FOLDER_VARIABLE = "ORBIT_RESUME_DIR"
DEFAULT_RESUME_FOLDER = Path.home() / "OpenBot" / "Shared" / "resume"


class ResumeFolder:
    """The one folder the script reads and writes.

    The arguments come from an agent, so a wrong or crafted path must not reach any other file.
    """

    def __init__(self, root: Path) -> None:
        self._root = root.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> ResumeFolder:
        """The folder named by ORBIT_RESUME_DIR, or the shared OpenBot resume folder."""
        return cls(Path(os.environ.get(RESUME_FOLDER_VARIABLE) or DEFAULT_RESUME_FOLDER))

    def file(self, argument: str) -> Path:
        """The path an argument names, which must stay inside the folder.

        >>> ResumeFolder(Path("resume")).file("../secrets.txt")
        Traceback (most recent call last):
        resume_content.TailoringError: Expected a path inside ...
        """
        path = (self._root / Path(argument).expanduser()).resolve()
        if not path.is_relative_to(self._root):
            raise TailoringError(f'Expected a path inside "{self._root}", received "{argument}"')
        return path


def output_path(out_dir: Path, candidate: str, company: str, job_id: str) -> Path:
    """Where the resume for this job goes: the company and job id keep files apart and findable.

    >>> output_path(Path("out"), "Ana Lima", "Acme/BR", "li-1").name
    'Ana Lima - Acme BR - li-1.docx'
    """
    name = UNSAFE_FILE_CHARACTERS.sub(" ", f"{candidate} - {company} - {job_id}")
    return out_dir / f"{' '.join(name.split())}.docx"


def build(arguments: argparse.Namespace, folder: ResumeFolder) -> Path:
    """Tailors the base resume for the job and renders it; raises TailoringError on a broken rule."""
    base = load_base(folder.file(arguments.base))
    tailoring = load_tailoring(folder.file(arguments.tailoring))
    resume = tailor(base.resume, tailoring)
    output = output_path(folder.file(arguments.out_dir), base.candidate, tailoring.company, tailoring.job_id)
    DocxTemplate(folder.file(arguments.template), base.template_layout).render(resume, output)
    return output


def main(argv: list[str], folder: ResumeFolder) -> int:
    """Runs the command line and prints its one JSON line.

    >>> main(["--base", "base-resume.json", ...], ResumeFolder.from_environment())  # doctest: +SKIP
    """
    parser = argparse.ArgumentParser(description="Build a tailored .docx resume for one job.")
    for option in ("--base", "--template", "--tailoring", "--out-dir"):
        parser.add_argument(option, required=True)
    try:
        output = build(parser.parse_args(argv), folder)
    except TailoringError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps({"output": str(output)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:], ResumeFolder.from_environment()))
