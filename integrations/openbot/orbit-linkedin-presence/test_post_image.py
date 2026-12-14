"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import unittest
from typing import Any

import post_image
from post_image import main
from test_activity import LinkedInFolderOnDisk

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(post_image))
    return tests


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
