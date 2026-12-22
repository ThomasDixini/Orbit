"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import unittest
from pathlib import Path
from typing import Any

import post_image
from post_image import main
from test_activity import LinkedInFolderOnDisk

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(post_image))
    return tests


class FakeCamera:
    """Stands in for the hidden browser: saves a file and says how big the page was."""

    def __init__(self, width: int = 1080, height: int = 1350) -> None:
        self.size = (width, height)

    def __call__(self, html: str, out: Path) -> tuple[int, int]:
        out.write_bytes(PNG_SIGNATURE)
        return self.size


class PostImageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = LinkedInFolderOnDisk()
        self.addCleanup(self.disk.close)

    def run_main(self, *argv: str) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(list(argv), self.disk.folder)
        return code, json.loads(output.getvalue())

    def test_draws_a_card_with_its_points(self) -> None:
        code, result = self.run_main("card", "--out", "media/a.png", "--title", "Minimal APIs", "--point", "Um", "--point", "Dois")

        self.assertEqual(code, 0)
        self.assertEqual((self.disk.root / "media" / "a.png").read_bytes()[:8], PNG_SIGNATURE)
        self.assertEqual(result["image"], str(self.disk.root / "media" / "a.png"))

    def test_draws_a_code_panel(self) -> None:
        snippet = self.disk.write("media/snippet.cs", 'app.MapGet("/ping", () => "pong");\n')

        code, _ = self.run_main("code", "--out", "media/b.png", "--title", "Endpoint", "--code-file", snippet)

        self.assertEqual(code, 0)
        self.assertEqual((self.disk.root / "media" / "b.png").read_bytes()[:8], PNG_SIGNATURE)

    def test_refuses_a_snippet_that_would_not_fit(self) -> None:
        snippet = self.disk.write("media/long.cs", "\n".join("x" * 10 for _ in range(13)))

        code, result = self.run_main("code", "--out", "media/c.png", "--title", "Longo", "--code-file", snippet)

        self.assertEqual(code, 2)
        self.assertIn("13 lines", result["error"])

    def test_refuses_a_card_without_points(self) -> None:
        code, result = self.run_main("card", "--out", "media/d.png", "--title", "Sem pontos")

        self.assertEqual(code, 2)
        self.assertIn("--point", result["error"])

    def photograph(self, html: str, camera: FakeCamera) -> tuple[int, dict[str, Any]]:
        source = self.disk.write("media/p.html", html)
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(["page", "--out", "media/p.png", "--html-file", source], self.disk.folder, camera)
        return code, json.loads(output.getvalue())

    def test_photographs_a_designed_page(self) -> None:
        code, result = self.photograph('<svg xmlns="http://www.w3.org/2000/svg"></svg>', FakeCamera())

        self.assertEqual((code, Path(result["image"]).name), (0, "p.png"))

    def test_refuses_and_removes_a_page_taller_than_the_image(self) -> None:
        code, result = self.photograph("<p>x</p>", FakeCamera(height=1600))

        self.assertEqual(code, 2)
        self.assertIn("1080x1600", result["error"])
        self.assertFalse((self.disk.root / "media" / "p.png").exists())

    def test_refuses_a_page_that_loads_an_outside_file(self) -> None:
        code, result = self.photograph('<img src="https://acme.test/logo.png">', FakeCamera())

        self.assertEqual(code, 2)
        self.assertIn("outside file", result["error"])

    def test_refuses_a_page_without_its_file(self) -> None:
        code, result = self.run_main("page", "--out", "media/p.png")

        self.assertEqual(code, 2)
        self.assertIn("--html-file", result["error"])

    def test_refuses_points_that_would_run_over_the_footer(self) -> None:
        long_points = [value for _ in range(5) for value in ("--point", "palavra " * 9)]

        code, result = self.run_main("card", "--out", "media/f.png", "--title", "Um título que ocupa três linhas inteiras", *long_points)

        self.assertEqual(code, 2)
        self.assertIn("do not fit", result["error"])

    def test_refuses_a_path_outside_the_folder(self) -> None:
        code, result = self.run_main("card", "--out", "../x.png", "--title", "T", "--point", "P")

        self.assertEqual(code, 2)
        self.assertIn("Expected a path inside", result["error"])

    def test_refuses_an_output_that_is_not_a_png(self) -> None:
        code, result = self.run_main("card", "--out", "media/e.jpg", "--title", "T", "--point", "P")

        self.assertEqual(code, 2)
        self.assertIn(".png", result["error"])


if __name__ == "__main__":
    unittest.main()
