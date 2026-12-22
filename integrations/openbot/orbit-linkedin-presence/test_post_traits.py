"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import doctest
import unittest

import post_traits


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(post_traits))
    return tests


class PostTraitsTests(unittest.TestCase):
    def test_a_version_or_a_language_name_is_not_a_number_hook(self) -> None:
        self.assertEqual(post_traits.hook_of("Hoje a Microsoft saiu em defesa do C#."), "afirmação")

    def test_an_empty_post_has_traits_too(self) -> None:
        self.assertEqual(post_traits.hook_of(""), "afirmação")
        self.assertEqual(post_traits.close_of(""), "termina sem pergunta")

    def test_a_single_post_is_never_a_breakout(self) -> None:
        self.assertEqual(post_traits.breakouts([(24000, "only")]), [])

    def test_posts_with_a_similar_reach_have_no_breakout(self) -> None:
        self.assertEqual(post_traits.breakouts([(100, "a"), (120, "b"), (200, "c")]), [])


if __name__ == "__main__":
    unittest.main()
