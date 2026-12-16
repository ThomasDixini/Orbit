"""Exports a tailored .docx resume to PDF with the Microsoft Word installed on the user's PC.

Word draws the PDF exactly as the user would see it, fonts and layout included, which no pure-Python library
does for a .docx. The applier sends this PDF, so the user no longer has to open Word and export it by hand.

Usage:
    exporter = WordPdfExporter()
    exporter.export(Path("out/Ana Lima - Acme - li-1.docx"))  # writes out/Ana Lima - Acme - li-1.pdf
"""

from __future__ import annotations

import os
import subprocess
from collections.abc import Callable
from pathlib import Path

from resume_content import TailoringError

WORD_EXPORT_FORMAT_PDF = 17
EXPORT_TIMEOUT_SECONDS = 180
SOURCE_VARIABLE = "ORBIT_DOCX_SOURCE"
TARGET_VARIABLE = "ORBIT_PDF_TARGET"

# The paths travel in environment variables, never inside the script text, so a quote or a dollar sign in a
# company's name cannot change what PowerShell runs. Word always quits, even when the export fails.
WORD_SCRIPT = (
    "$ErrorActionPreference = 'Stop'; "
    "$word = New-Object -ComObject Word.Application; "
    "try { $word.Visible = $false; $word.DisplayAlerts = 0; "
    f"$document = $word.Documents.Open($env:{SOURCE_VARIABLE}, $false, $true); "
    f"try {{ $document.ExportAsFixedFormat($env:{TARGET_VARIABLE}, {WORD_EXPORT_FORMAT_PDF}) }} "
    "finally { $document.Close(0) } } "
    "finally { $word.Quit() }"
)

CommandRunner = Callable[[list[str], dict[str, str]], subprocess.CompletedProcess[str]]


def run_command(command: list[str], environment: dict[str, str]) -> subprocess.CompletedProcess[str]:
    """Runs a command to the end and captures its output; the real runner behind WordPdfExporter."""
    return subprocess.run(
        command, env=environment, capture_output=True, text=True, timeout=EXPORT_TIMEOUT_SECONDS, check=False
    )


def pdf_path(docx: Path) -> Path:
    """The PDF that goes with a .docx: same folder, same name, so the applier finds it.

    >>> pdf_path(Path("out/Ana Lima - Acme - li-1.docx")).name
    'Ana Lima - Acme - li-1.pdf'
    """
    return docx.with_suffix(".pdf")


class WordPdfExporter:
    """Turns a .docx into a PDF by driving Word through PowerShell, which every Windows PC has."""

    def __init__(self, runner: CommandRunner = run_command) -> None:
        self._runner = runner

    def export(self, docx: Path) -> Path:
        """Writes the PDF next to the .docx and returns its path; raises TailoringError when Word fails."""
        target = pdf_path(docx)
        environment = {**os.environ, SOURCE_VARIABLE: str(docx), TARGET_VARIABLE: str(target)}
        command = ["powershell", "-NoProfile", "-NonInteractive", "-Command", WORD_SCRIPT]
        try:
            finished = self._runner(command, environment)
        except (OSError, subprocess.TimeoutExpired) as error:
            message = f'Expected Word to export "{docx.name}" to PDF, but it could not run: {error}'
            raise TailoringError(message) from None
        self._require_pdf(finished, target)
        return target

    @staticmethod
    def _require_pdf(finished: subprocess.CompletedProcess[str], target: Path) -> None:
        """Fails with Word's own message when the export did not leave a PDF behind."""
        if finished.returncode == 0 and target.is_file():
            return
        detail = " ".join((finished.stderr or finished.stdout or "no output").split())[:300]
        raise TailoringError(
            f'Expected Word to write "{target.name}" (exit code 0), received exit code {finished.returncode}: {detail}'
        )
