"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-scout"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
import urllib.error
from pathlib import Path
from typing import Any

import fetch_boards
from fetch_boards import Fetcher, main
from test_boards import ASHBY_ANSWER, GREENHOUSE_ANSWER, LEVER_ANSWER, REMOTIVE_ANSWER

GREENHOUSE_URL = "https://boards-api.greenhouse.io/v1/boards/gitlab/jobs?content=true"
LEVER_URL = "https://api.lever.co/v0/postings/acme?mode=json"
ASHBY_URL = "https://api.ashbyhq.com/posting-api/job-board/acme?includeCompensation=true"
REMOTIVE_URL = "https://remotive.com/api/remote-jobs?search=c%23"
PREFERENCES = {
    "keywords": [".net", "c#", "backend engineer"],
    "excludeWords": ["intern"],
    "excludeCompanies": [],
    "maxAgeDays": 7,
    "maxBoardCandidates": 60,
    "boards": {"greenhouse": ["gitlab"], "lever": [{"slug": "acme", "company": "Acme"}], "ashby": []},
    "remotiveSearches": ["c#"],
    "browser": {"searches": ["Desenvolvedor .NET"]},
}


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(fetch_boards))
    return tests


class FakeFetcher(Fetcher):
    """Answers from memory and records the addresses asked; an Exception answer is raised."""

    def __init__(self, answers: dict[str, Any]) -> None:
        self.answers = answers
        self.asked: list[str] = []

    def get_json(self, url: str) -> Any:
        self.asked.append(url)
        answer = self.answers[url]
        if isinstance(answer, Exception):
            raise answer
        return answer


def all_answers() -> dict[str, Any]:
    return {
        GREENHOUSE_URL: GREENHOUSE_ANSWER,
        LEVER_URL: LEVER_ANSWER,
        ASHBY_URL: ASHBY_ANSWER,
        REMOTIVE_URL: REMOTIVE_ANSWER,
    }


class ScriptRun:
    """Runs the script in a temporary folder holding the preferences and the known files."""

    def __init__(self, preferences: dict[str, Any] = PREFERENCES) -> None:
        self._folder = tempfile.TemporaryDirectory()
        self.root = Path(self._folder.name)
        self.write("preferences.json", preferences)

    def write(self, name: str, content: Any) -> str:
        path = self.root / name
        path.write_text(json.dumps(content), encoding="utf-8")
        return str(path)

    def run(self, fetcher: Fetcher, *extra: str) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        arguments = ["--preferences", str(self.root / "preferences.json"), "--today", "2026-12-09", *extra]
        with contextlib.redirect_stdout(output):
            code = main(arguments, fetcher)
        return code, json.loads(output.getvalue())

    def close(self) -> None:
        self._folder.cleanup()


class FetchBoardsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.script = ScriptRun()
        self.addCleanup(self.script.close)

    def test_asks_each_board_once(self) -> None:
        fetcher = FakeFetcher(all_answers())

        self.script.run(fetcher)

        self.assertEqual(fetcher.asked, [GREENHOUSE_URL, LEVER_URL, REMOTIVE_URL])

    def test_lists_the_recent_postings_that_fit_newest_first(self) -> None:
        code, report = self.script.run(FakeFetcher(all_answers()))

        self.assertEqual(code, 0)
        self.assertEqual([candidate["id"] for candidate in report["candidates"]], ["gh-8955474002", "rm-2091045"])
        self.assertEqual(report["candidates"][0]["workMode"], "remote")
        self.assertEqual(report["skipped"], {"known": 0, "title": 0, "excluded": 0, "old": 1, "overLimit": 0})
        self.assertEqual(report["errors"], [])

    def test_skips_the_postings_orbit_already_holds(self) -> None:
        postings = self.script.write("postings.json", [{"id": "gh-8955474002", "title": "Backend Engineer"}])
        jobs = self.script.write("jobs.json", ["rm-2091045"])

        _, report = self.script.run(FakeFetcher(all_answers()), "--known", postings, "--known", jobs)

        self.assertEqual(report["candidates"], [])
        self.assertEqual(report["skipped"]["known"], 2)

    def test_keeps_only_titles_with_a_keyword(self) -> None:
        self.script.write("preferences.json", {**PREFERENCES, "keywords": ["java"], "maxAgeDays": 400})

        _, report = self.script.run(FakeFetcher(all_answers()))

        self.assertEqual(report["candidates"], [])
        self.assertEqual(report["skipped"]["title"], 3)

    def test_drops_excluded_words_and_companies(self) -> None:
        preferences = {**PREFERENCES, "excludeWords": ["backend"], "excludeCompanies": ["Unio Digital"]}
        self.script.write("preferences.json", preferences)

        _, report = self.script.run(FakeFetcher(all_answers()))

        self.assertEqual(report["skipped"]["excluded"], 2)

    def test_stops_at_the_limit_and_counts_the_rest(self) -> None:
        self.script.write("preferences.json", {**PREFERENCES, "maxBoardCandidates": 1})

        _, report = self.script.run(FakeFetcher(all_answers()))

        self.assertEqual([candidate["id"] for candidate in report["candidates"]], ["gh-8955474002"])
        self.assertEqual(report["skipped"]["overLimit"], 1)

    def test_counts_a_posting_found_by_two_searches_once(self) -> None:
        self.script.write("preferences.json", {**PREFERENCES, "boards": {}, "remotiveSearches": ["c#", ".net"]})
        answers = {REMOTIVE_URL: REMOTIVE_ANSWER, "https://remotive.com/api/remote-jobs?search=.net": REMOTIVE_ANSWER}

        _, report = self.script.run(FakeFetcher(answers))

        self.assertEqual(len(report["candidates"]), 1)
        self.assertEqual(report["skipped"]["known"], 1)

    def test_reports_a_failing_board_and_runs_the_others(self) -> None:
        answers = all_answers()
        answers[GREENHOUSE_URL] = urllib.error.HTTPError(GREENHOUSE_URL, 404, "Not Found", {}, None)
        answers[LEVER_URL] = {"unexpected": "shape"}

        code, report = self.script.run(FakeFetcher(answers))

        self.assertEqual(code, 0)
        self.assertEqual(
            report["errors"],
            [
                {"board": "greenhouse:gitlab", "error": "HTTP 404"},
                {"board": "lever:acme", "error": "Expected a list of jobs in the answer"},
            ],
        )
        self.assertEqual([candidate["id"] for candidate in report["candidates"]], ["rm-2091045"])

    def test_fails_with_code_2_when_the_preferences_are_missing(self) -> None:
        (self.script.root / "preferences.json").unlink()

        code, report = self.script.run(FakeFetcher({}))

        self.assertEqual(code, 2)
        self.assertIn("Could not read the input", report["error"])


if __name__ == "__main__":
    unittest.main()
