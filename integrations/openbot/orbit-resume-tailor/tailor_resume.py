"""Builds one tailored .docx resume for one job.

Usage:
    python tailor_resume.py --base base-resume.json --template template.docx \
        --tailoring tailored/li-4100000001.json --out-dir out

Prints one JSON line: the output path, or the rule the tailoring broke (exit code 2).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from resume_content import TailoringError, load_base, load_tailoring, tailor
from resume_docx import DocxTemplate

UNSAFE_FILE_CHARACTERS = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')


def output_path(out_dir: Path, candidate: str, company: str, job_id: str) -> Path:
    """Where the resume for this job goes: the company and job id keep files apart and findable.

    >>> output_path(Path("out"), "Ana Lima", "Acme/BR", "li-1").name
    'Ana Lima - Acme BR - li-1.docx'
    """
    name = UNSAFE_FILE_CHARACTERS.sub(" ", f"{candidate} - {company} - {job_id}")
    return out_dir / f"{' '.join(name.split())}.docx"


def build(arguments: argparse.Namespace) -> Path:
    """Tailors the base resume for the job and renders it; raises TailoringError on a broken rule."""
    base = load_base(Path(arguments.base))
    tailoring = load_tailoring(Path(arguments.tailoring))
    resume = tailor(base.resume, tailoring)
    output = output_path(Path(arguments.out_dir), base.candidate, tailoring.company, tailoring.job_id)
    DocxTemplate(Path(arguments.template), base.template_layout).render(resume, output)
    return output


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Build a tailored .docx resume for one job.")
    for option in ("--base", "--template", "--tailoring", "--out-dir"):
        parser.add_argument(option, required=True)
    try:
        output = build(parser.parse_args(argv))
    except TailoringError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps({"output": str(output)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
