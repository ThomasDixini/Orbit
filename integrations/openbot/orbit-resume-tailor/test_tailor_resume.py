"""Run with: python -m unittest discover -s integrations/openbot/orbit-resume-tailor"""

from __future__ import annotations

import contextlib
import io
import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from pdf_export import WordPdfExporter
from resume_content import TailoringError
from tailor_resume import RESUME_FOLDER_VARIABLE, ResumeFolder, main, output_path
from test_pdf_export import FakeWord
from test_resume_docx import LAYOUT, MiniTemplate

BASE_RESUME = {
    "candidate": "Ana Lima",
    "template": LAYOUT,
    "sectionTitles": {"summary": "Goal", "experience": "Experience", "projects": "Projects", "education": "Education"},
    "summary": "Backend developer with C#.",
    "experience": [
        {"id": "acme", "heading": "Dev at Acme", "bullets": [
            {"id": "b1", "text": "Built **APIs**."},
            {"id": "b2", "text": "Analysed and corrected production problems with logs, tracing each one to its root cause."},
        ]},
    ],
    "techStackLabel": "Stack:",
    "techStack": ["C#", "SQL Server"],
    "education": ["BSc in Computer Science"],
}
TAILORING = {
    "jobId": "li-1",
    "company": "Globex",
    "summary": "C# developer who builds APIs over SQL Server for payment companies.",
    "experience": [
        {"id": "acme", "bullets": [{"from": "b1", "text": "Built the C# **APIs** that partners call, over SQL Server."}]}
    ],
    "techStack": ["C#"],
    "posting": {
        "title": "Payments Developer",
        "mustHave": ["C#", "SQL Server"],
        "niceToHave": ["Kafka"],
        "duties": ["Build partner APIs", "Tune queries"],
    },
}
ARGUMENTS = ["--base", "base-resume.json", "--template", "template.docx", "--tailoring", "li-1.json", "--out-dir", "out"]


class ResumeFolderTests(unittest.TestCase):
    def setUp(self) -> None:
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.folder = ResumeFolder(self.root)

    def test_resolves_a_relative_path_inside_the_folder(self) -> None:
        path = self.folder.file("tailored/li-1.json")

        self.assertEqual(path, self.root / "tailored" / "li-1.json")

    def test_accepts_an_absolute_path_inside_the_folder(self) -> None:
        inside = str(self.root / "out")

        path = self.folder.file(inside)

        self.assertEqual(path, self.root / "out")

    def test_rejects_a_path_that_climbs_out_of_the_folder(self) -> None:
        with self.assertRaisesRegex(TailoringError, r"\.\./secrets\.txt"):
            self.folder.file("../secrets.txt")

    def test_rejects_an_absolute_path_outside_the_folder(self) -> None:
        outside = str(self.root.parent / "elsewhere.json")

        with self.assertRaisesRegex(TailoringError, "elsewhere"):
            self.folder.file(outside)

    def test_reads_the_folder_from_the_environment(self) -> None:
        with mock.patch.dict(os.environ, {RESUME_FOLDER_VARIABLE: str(self.root)}):
            folder = ResumeFolder.from_environment()

        self.assertEqual(folder.file("x.json"), self.root / "x.json")


class OutputPathTests(unittest.TestCase):
    def test_replaces_characters_a_file_name_cannot_hold(self) -> None:
        path = output_path(Path("out"), "Ana Lima", "Acme/BR: Labs", "li-1")

        self.assertEqual(path.name, "Ana Lima - Acme BR Labs - li-1.docx")


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        MiniTemplate().write(self.root / "template.docx")
        self.write_json("base-resume.json", BASE_RESUME)

    def write_json(self, name: str, content: dict[str, object]) -> None:
        (self.root / name).write_text(json.dumps(content), encoding="utf-8")

    def run_main(self, arguments: list[str], word: FakeWord | None = None) -> tuple[int, dict[str, str]]:
        printed = io.StringIO()
        with contextlib.redirect_stdout(printed):
            exit_code = main(arguments, ResumeFolder(self.root), WordPdfExporter(word or FakeWord()))
        return exit_code, json.loads(printed.getvalue())

    def test_builds_the_resume_and_its_pdf_and_prints_both_paths(self) -> None:
        self.write_json("li-1.json", TAILORING)

        exit_code, printed = self.run_main(ARGUMENTS)

        output = self.root / "out" / "Ana Lima - Globex - li-1.docx"
        pdf = self.root / "out" / "Ana Lima - Globex - li-1.pdf"
        self.assertEqual((exit_code, printed), (0, {"output": str(output), "pdf": str(pdf), "gaps": ["Kafka"]}))
        self.assertIn("Built", zipfile.ZipFile(output).read("word/document.xml").decode("utf-8"))

    def test_builds_only_the_docx_with_no_pdf(self) -> None:
        self.write_json("li-1.json", TAILORING)
        word = FakeWord()

        exit_code, printed = self.run_main([*ARGUMENTS, "--no-pdf"], word)

        self.assertEqual((exit_code, list(printed)), (0, ["output", "gaps"]))
        self.assertEqual(word.calls, [])

    def test_prints_why_word_failed_and_exits_with_2(self) -> None:
        self.write_json("li-1.json", TAILORING)

        exit_code, printed = self.run_main(ARGUMENTS, FakeWord(exit_code=1, writes_pdf=False, error="busy"))

        self.assertEqual(exit_code, 2)
        self.assertIn("busy", printed["error"])

    def test_prints_the_broken_rule_and_exits_with_2(self) -> None:
        self.write_json("li-1.json", {**TAILORING, "techStack": []})

        exit_code, printed = self.run_main(ARGUMENTS)

        self.assertEqual(exit_code, 2)
        self.assertIn("non-empty", printed["error"])

    def test_refuses_a_tailoring_that_copies_the_base_resume_and_builds_nothing(self) -> None:
        copied = [{"id": "acme", "bullets": [{"from": "b1"}]}]
        self.write_json("li-1.json", {**TAILORING, "experience": copied})

        exit_code, printed = self.run_main(ARGUMENTS)

        self.assertEqual(exit_code, 2)
        self.assertIn("1 of 1 bullets copy the base resume", printed["error"])
        self.assertFalse((self.root / "out").exists())

    def test_refuses_the_bullets_written_for_another_job(self) -> None:
        self.write_json("li-1.json", TAILORING)
        self.write_json("li-2.json", {**TAILORING, "jobId": "li-2"})

        exit_code, printed = self.run_main(ARGUMENTS)

        self.assertEqual(exit_code, 2)
        self.assertIn("already written for li-2", printed["error"])

    def test_refuses_a_file_outside_the_resume_folder(self) -> None:
        arguments = [*ARGUMENTS[:5], "../li-1.json", *ARGUMENTS[6:]]

        exit_code, printed = self.run_main(arguments)

        self.assertEqual(exit_code, 2)
        self.assertIn("../li-1.json", printed["error"])


if __name__ == "__main__":
    unittest.main()
