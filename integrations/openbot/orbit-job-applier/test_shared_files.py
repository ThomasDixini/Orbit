"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from apply_browser import BrowserError, SharedFiles


class SharedFilesTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ("resume/out/cv.pdf", "resume/out/notes.txt", "resume/secrets.pdf", "linkedin/media/a.png",
                     "linkedin/media/a.html", "linkedin/activity.png", "linkedin/activity.txt"):
            self.write(name, "x")
        self.files = SharedFiles(self.root / "resume", self.root / "linkedin")

    def write(self, name: str, content: str) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def test_accepts_a_resume_and_a_post_image(self) -> None:
        names = [self.files.attachment(argument).name for argument in ("out/cv.pdf", "media/a.png")]

        self.assertEqual(names, ["cv.pdf", "a.png"])

    def test_refuses_any_other_file(self) -> None:
        outside = str(self.root / "resume" / "secrets.pdf")
        for argument in ("secrets.pdf", "../secrets.pdf", outside, "out/notes.txt", "out/missing.pdf",
                         "media/a.html", "media/../activity.png"):
            with self.subTest(argument=argument):
                self.assertRaises(BrowserError, self.files.attachment, argument)

    def test_reads_only_the_texts_written_for_linkedin(self) -> None:
        self.write("linkedin/drafts/c1.txt", "Boa pergunta.\n")

        self.assertEqual(self.files.text("drafts/c1.txt"), "Boa pergunta.")
        for argument in ("activity.txt", "drafts/../activity.txt", "media/a.html", "posts/missing.txt"):
            with self.subTest(argument=argument):
                self.assertRaises(BrowserError, self.files.text, argument)


if __name__ == "__main__":
    unittest.main()
