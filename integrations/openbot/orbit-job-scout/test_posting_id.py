"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-scout"""

from __future__ import annotations

import contextlib
import doctest
import io
import re
import unittest

import posting_id
from posting_id import main, web_id


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(posting_id))
    return tests


def run(*arguments: str) -> tuple[int, str]:
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        code = main(list(arguments))
    return code, output.getvalue().strip()


class WebIdTests(unittest.TestCase):
    def test_is_an_id_orbit_accepts(self) -> None:
        self.assertRegex(web_id("https://careers.acme.test/jobs/1"), re.compile(r"^web-[0-9a-f]{16}$"))

    def test_ignores_tracking_parameters_and_the_fragment(self) -> None:
        self.assertEqual(
            web_id("https://careers.acme.test/jobs/1?gh_src=abc&utm_medium=x#top"),
            web_id("https://careers.acme.test/jobs/1"),
        )

    def test_tells_two_jobs_of_one_page_apart_by_their_query(self) -> None:
        self.assertNotEqual(
            web_id("https://careers.acme.test/jobs?id=1"), web_id("https://careers.acme.test/jobs?id=2")
        )


class MainTests(unittest.TestCase):
    def test_prints_the_id_of_the_url(self) -> None:
        code, output = run("https://careers.acme.test/jobs/1")

        self.assertEqual(code, 0)
        self.assertEqual(output, web_id("https://careers.acme.test/jobs/1"))

    def test_refuses_anything_but_one_web_address(self) -> None:
        self.assertEqual(run()[0], 2)
        self.assertEqual(run("careers.acme.test/jobs/1")[0], 2)
        self.assertEqual(run("https://a.test", "https://b.test")[0], 2)


if __name__ == "__main__":
    unittest.main()
