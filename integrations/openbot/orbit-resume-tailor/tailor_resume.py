"""Builds one tailored resume for one job: the .docx, then its PDF through Word.

Usage:
    python tailor_resume.py --base base-resume.json --template template.docx \
        --tailoring tailored/li-4100000001.json --out-dir out

Every path is relative to the resume folder, `~/OpenBot/Shared/resume` unless the ORBIT_RESUME_DIR
environment variable names another one; an absolute path is accepted only inside that folder.
`--no-pdf` builds only the .docx, for a PC without Word.

Prints one JSON line: the .docx and PDF paths with the job's `gaps` (skills the base resume does not show), or
the rule the tailoring broke, such as a resume too close to the base one, or why Word failed (exit code 2).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

from pdf_export import WordPdfExporter
from resume_content import Resume, TailoringError, load_base, load_tailoring, tailor
from resume_docx import DocxTemplate
from resume_fit import Posting, Stretch, check_fit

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


def bullets_of_other_jobs(base: Resume, tailoring_file: Path, job_id: str) -> dict[str, list[str]]:
    """The bullets of the resumes written for other jobs, read from the tailoring files next to this one.

    Only files written for a posting count: the older ones are all copies of the base resume.
    """
    originals = {b.id: b.text for entry in (*base.experience, *base.projects) for b in entry.bullets}
    others: dict[str, list[str]] = {}
    for path in tailoring_file.parent.glob("*.json"):
        try:
            other = load_tailoring(path)
        except (KeyError, TypeError, ValueError):
            continue
        if other.job_id != job_id and other.posting:
            chosen = [bullet for entry in (*other.experience, *other.projects) for bullet in entry["bullets"]]
            others[other.job_id] = [b.get("text") or originals.get(b.get("from", ""), "") for b in chosen]
    return others


def build(arguments: argparse.Namespace, folder: ResumeFolder) -> tuple[Path, list[str]]:
    """Renders the resume for the job; returns its path and the job's gaps. Raises TailoringError on a broken rule."""
    base = load_base(folder.file(arguments.base))
    tailoring_file = folder.file(arguments.tailoring)
    tailoring = load_tailoring(tailoring_file)
    resume = tailor(base.resume, tailoring)
    others = bullets_of_other_jobs(base.resume, tailoring_file, tailoring.job_id)
    gaps = check_fit(
        base.resume, resume, Posting.of(tailoring.posting), others, Stretch.all_of(tailoring.stretch)
    )
    output = output_path(folder.file(arguments.out_dir), base.candidate, tailoring.company, tailoring.job_id)
    DocxTemplate(folder.file(arguments.template), base.template_layout).render(resume, output)
    return output, gaps


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    """The command line: the four files, and whether to skip the PDF."""
    parser = argparse.ArgumentParser(description="Build a tailored .docx resume for one job, and its PDF.")
    for option in ("--base", "--template", "--tailoring", "--out-dir"):
        parser.add_argument(option, required=True)
    parser.add_argument("--no-pdf", action="store_true", help="Build only the .docx")
    return parser.parse_args(argv)


def build_files(arguments: argparse.Namespace, folder: ResumeFolder, exporter: WordPdfExporter) -> dict[str, object]:
    """Builds the .docx and, unless --no-pdf, its PDF; returns the paths of what was written and the gaps."""
    output, gaps = build(arguments, folder)
    if arguments.no_pdf:
        return {"output": str(output), "gaps": gaps}
    return {"output": str(output), "pdf": str(exporter.export(output)), "gaps": gaps}


def main(argv: list[str], folder: ResumeFolder, exporter: WordPdfExporter) -> int:
    """Runs the command line and prints its one JSON line.

    >>> main(["--base", "base-resume.json", ...], ResumeFolder(Path("resume")), WordPdfExporter())  # doctest: +SKIP
    """
    try:
        written = build_files(parse_arguments(argv), folder, exporter)
    except TailoringError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(written, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:], ResumeFolder.from_environment(), WordPdfExporter()))
