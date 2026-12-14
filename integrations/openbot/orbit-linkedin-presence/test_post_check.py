"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import unittest
from typing import Any

import post_check
from post_check import main, review
from test_activity import LinkedInFolderOnDisk

GOOD_POST = (
    "Menos código não é menos design.\n\n"
    "Migrei uma API de controllers para Minimal APIs e o que mudou foi onde as regras moram.\n\n"
    "E vocês, separam os endpoints por feature ou por camada?\n\n"
    "#dotnet #csharp #aspnetcore"
)


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(post_check))
    return tests


class ReviewTests(unittest.TestCase):
    def test_passes_a_post_that_follows_the_rules(self) -> None:
        result = review(GOOD_POST)

        self.assertEqual((result["errors"], result["warnings"]), ([], []))
        self.assertEqual(result["stats"], {
            "characters": len(GOOD_POST), "firstLine": 32, "paragraphs": 4,
            "hashtags": ["#dotnet", "#csharp", "#aspnetcore"], "links": 0,
        })

    def test_refuses_an_empty_post(self) -> None:
        self.assertEqual(review("")["errors"], ["The post is empty"])

    def test_refuses_more_than_linkedin_takes(self) -> None:
        errors = review("a" * 3001)["errors"]

        self.assertEqual(errors, ["LinkedIn takes at most 3000 characters, and the post has 3001"])

    def test_refuses_template_text_left_in_the_draft(self) -> None:
        errors = review("Veja em [link] o que a {{empresa}} fez. TODO: número")["errors"]

        self.assertEqual(errors, [
            'Template text left in the post: "[link]"', 'Template text left in the post: "{{"',
            'Template text left in the post: "}}"', 'Template text left in the post: "TODO"',
        ])

    def test_lets_the_portuguese_word_todo_pass(self) -> None:
        self.assertEqual(review("Passei o dia todo nisso. Todo deploy tem um porquê.")["errors"], [])

    def test_warns_about_a_long_first_line(self) -> None:
        warnings = review("a" * 151 + "\n\nresto")["warnings"]

        self.assertEqual(warnings, ["The first line has 151 characters: about the first 150 show before '...mais'"])

    def test_warns_about_too_many_hashtags_but_not_about_csharp(self) -> None:
        warnings = review("C# e F# no dia a dia.\n\n#a #b #c #d #e #f")["warnings"]

        self.assertEqual(warnings, ["6 hashtags: use up to 5"])

    def test_warns_about_a_link(self) -> None:
        warnings = review("O repositório está em https://github.com/ana/orbit")["warnings"]

        self.assertEqual(warnings, ["A link in the post: keep it only when the post is about that link"])

    def test_warns_about_a_long_paragraph(self) -> None:
        warnings = review("Abertura.\n\n" + "palavra " * 80)["warnings"]

        self.assertEqual(warnings, ["A paragraph of 639 characters: break it up"])


class CopiedTextTests(unittest.TestCase):
    TREND = "Parei de usar controllers e meus endpoints ficaram muito mais simples de testar e de manter no time."

    def test_refuses_a_run_of_words_taken_from_a_trending_post(self) -> None:
        draft = "Abertura minha.\n\nParei de usar controllers e meus endpoints ficaram muito mais simples de testar."

        errors = review(draft, [self.TREND])["errors"]

        self.assertEqual(len(errors), 1)
        self.assertIn("Text copied from a trending post", errors[0])

    def test_accepts_the_same_topic_in_other_words(self) -> None:
        draft = "Troquei controllers por Minimal APIs: o código de teste encolheu e o time entendeu o fluxo mais rápido."

        self.assertEqual(review(draft, [self.TREND])["errors"], [])


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = LinkedInFolderOnDisk()
        self.addCleanup(self.disk.close)

    def run_check(self, name: str) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(["--text-file", name], self.disk.folder)
        return code, json.loads(output.getvalue())

    def test_checks_a_draft_in_the_folder(self) -> None:
        name = self.disk.write("posts/2026-12-10-minimal-apis.txt", GOOD_POST + "\n")

        code, result = self.run_check(name)

        self.assertEqual((code, result["errors"]), (0, []))

    def test_checks_a_draft_against_the_trends_file(self) -> None:
        name = self.disk.write("posts/copy.txt", CopiedTextTests.TREND + "\n")
        sources = self.disk.write("trends.json", json.dumps([{"excerpt": CopiedTextTests.TREND}]))
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(["--text-file", name, "--sources-file", sources], self.disk.folder)

        self.assertEqual(code, 0)
        self.assertEqual(len(json.loads(output.getvalue())["errors"]), 1)

    def test_refuses_a_draft_out_of_the_folder(self) -> None:
        code, result = self.run_check("../draft.txt")

        self.assertEqual(code, 2)
        self.assertIn("Expected a path inside", result["error"])

    def test_tells_when_the_draft_is_missing(self) -> None:
        code, result = self.run_check("posts/missing.txt")

        self.assertEqual(code, 2)
        self.assertIn("missing.txt", result["error"])


if __name__ == "__main__":
    unittest.main()
