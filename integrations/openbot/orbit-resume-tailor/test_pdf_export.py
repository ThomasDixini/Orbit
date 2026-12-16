"""Run with: python -m unittest discover -s integrations/openbot/orbit-resume-tailor"""

from __future__ import annotations

import doctest
import subprocess
import tempfile
import unittest
from pathlib import Path

import pdf_export
from pdf_export import SOURCE_VARIABLE, TARGET_VARIABLE, WordPdfExporter
from resume_content import TailoringError


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(pdf_export))
    return tests


class FakeWord:
    """Stands in for PowerShell driving Word: records each call and writes the PDF when told to succeed."""

    def __init__(self, exit_code: int = 0, writes_pdf: bool = True, error: str = "") -> None:
        self.exit_code = exit_code
        self.writes_pdf = writes_pdf
        self.error = error
        self.calls: list[tuple[list[str], dict[str, str]]] = []

    def __call__(self, command: list[str], environment: dict[str, str]) -> subprocess.CompletedProcess[str]:
        self.calls.append((command, environment))
        if self.writes_pdf:
            Path(environment[TARGET_VARIABLE]).write_bytes(b"%PDF-1.7")
        return subprocess.CompletedProcess(command, self.exit_code, stdout="", stderr=self.error)


class BrokenShell:
    """Stands in for a PC where PowerShell cannot start."""

    def __call__(self, command: list[str], environment: dict[str, str]) -> subprocess.CompletedProcess[str]:
        raise FileNotFoundError("powershell not found")


class WordPdfExporterTests(unittest.TestCase):
    def setUp(self) -> None:
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.docx = self.root / "Ana Lima - Acme $(x) 'Labs' - li-1.docx"
        self.docx.write_bytes(b"docx")

    def test_writes_the_pdf_next_to_the_docx(self) -> None:
        exporter = WordPdfExporter(FakeWord())

        pdf = exporter.export(self.docx)

        self.assertEqual(pdf, self.root / "Ana Lima - Acme $(x) 'Labs' - li-1.pdf")
        self.assertTrue(pdf.is_file())

    def test_passes_the_paths_outside_the_script_so_a_name_cannot_inject_code(self) -> None:
        word = FakeWord()

        WordPdfExporter(word).export(self.docx)

        command, environment = word.calls[0]
        self.assertNotIn("Labs", " ".join(command))
        self.assertEqual(environment[SOURCE_VARIABLE], str(self.docx))

    def test_reports_words_message_when_the_export_fails(self) -> None:
        exporter = WordPdfExporter(FakeWord(exit_code=1, writes_pdf=False, error="Word could not open the file"))

        with self.assertRaisesRegex(TailoringError, "exit code 1: Word could not open the file"):
            exporter.export(self.docx)

    def test_fails_when_word_exits_well_but_leaves_no_pdf(self) -> None:
        exporter = WordPdfExporter(FakeWord(writes_pdf=False))

        with self.assertRaisesRegex(TailoringError, r"li-1\.pdf"):
            exporter.export(self.docx)

    def test_fails_clearly_when_powershell_cannot_run(self) -> None:
        exporter = WordPdfExporter(BrokenShell())

        with self.assertRaisesRegex(TailoringError, "powershell not found"):
            exporter.export(self.docx)


if __name__ == "__main__":
    unittest.main()
