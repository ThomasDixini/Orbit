"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-scout"""

from __future__ import annotations

import contextlib
import datetime
import doctest
import io
import json
import pathlib
import tempfile
import unittest
import urllib.parse

import search_plan

TODAY = datetime.date(2026, 12, 23)


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(search_plan))
    return tests


class PlanTests(unittest.TestCase):
    def test_starts_with_the_boolean_linkedin_search_and_the_posts(self) -> None:
        searches = search_plan.all_searches({"maxAgeDays": 10}, TODAY)

        first = urllib.parse.unquote_plus(searches[0].url)
        self.assertIn('(".NET" OR "C#" OR "ASP.NET") AND', first)
        self.assertIn("NOT (", first)
        self.assertIn("f_TPR=r864000", first)
        self.assertEqual(searches[3].key, "linkedin-posts|dotnet|Brasil")
        self.assertIn("/search/results/content/", searches[3].url)

    def test_names_linkedin_places_by_their_number_and_asks_for_remote_jobs(self) -> None:
        places = [
            urllib.parse.parse_qs(urllib.parse.urlsplit(search.url).query)
            for search in search_plan.all_searches({}, TODAY)[:3]
        ]

        self.assertEqual([place["geoId"] for place in places], [["106057199"], ["91000011"], ["100364837"]])
        self.assertTrue(all(place["f_WT"] == ["2"] and "location" not in place for place in places))

    def test_keeps_the_posts_query_within_what_linkedin_answers(self) -> None:
        for terms in (("Go",), ("Python", "Django", "FastAPI", "Flask", "Pandas")):
            with self.subTest(terms=terms):
                words = search_plan.posts_query(terms).replace(" AND ", " OR ").split(" OR ")

                self.assertLessEqual(len(words), 6)

    def test_covers_every_stack_on_every_site_once(self) -> None:
        keys = [search.key for search in search_plan.all_searches({}, TODAY)]

        self.assertEqual(len(keys), len(set(keys)))
        self.assertEqual(len(keys), 7 * len(search_plan.STARTER_STACKS))

    def test_searches_the_stacks_and_sites_the_agent_chose_and_not_the_dropped_ones(self) -> None:
        stacks = [
            {"name": "Data", "kind": "adjacent", "terms": ["Python", "Data Engineer"]},
            {"name": "PHP", "kind": "dropped", "terms": ["PHP"]},
        ]
        sites = [
            {"name": "acme", "url": "https://acme.test/jobs?q={term}"},
            {"name": "broken", "url": "https://acme.test/jobs"},
        ]

        searches = search_plan.all_searches({"discovery": {"stacks": stacks, "sites": sites}}, TODAY)

        self.assertEqual({search.key.split("|")[1] for search in searches}, {"Data"})
        self.assertIn(search_plan.Search("acme|Data|site", "https://acme.test/jobs?q=Python"), searches)
        self.assertNotIn("broken|Data|site", [search.key for search in searches])

    def test_skips_today_and_puts_new_then_fruitful_searches_first(self) -> None:
        searches = [search_plan.Search(key, "u") for key in ("done", "poor", "rich", "new")]
        log = [
            {"key": "done", "day": "2026-12-23"},
            {"key": "poor", "day": "2026-12-22", "inFunnel": 0},
            {"key": "rich", "day": "2026-12-22", "inFunnel": 4},
        ]

        keys = [search.key for search in search_plan.pending(searches, log, TODAY)]

        self.assertEqual(keys, ["new", "rich", "poor"])


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = pathlib.Path(folder.name)
        self.log = self.folder / "log.jsonl"
        self.preferences = self.folder / "preferences.json"
        self.preferences.write_text(json.dumps({"discovery": {"targetNewJobsPerRun": 20}}), encoding="utf-8")

    def run_main(self, command: str, *arguments: str) -> tuple[int, str]:
        output = io.StringIO()
        shared = ["--log", str(self.log), "--preferences", str(self.preferences), "--today", "2026-12-23"]
        with contextlib.redirect_stdout(output):
            code = search_plan.main([command, *shared, *arguments], self.folder)
        return code, output.getvalue()

    def log_searches(self, keys: list[str], new_each: int) -> None:
        for key in keys:
            self.run_main("log", "--key", key, "--new", str(new_each))

    def planned_keys(self) -> list[str]:
        return [line.split("\t")[0] for line in self.run_main("plan")[1].splitlines()]

    def test_a_run_is_incomplete_until_the_searches_and_the_target_are_met(self) -> None:
        self.log_searches(self.planned_keys()[:19], 2)
        self.assertEqual(self.run_main("status")[0], 1)

        self.log_searches(self.planned_keys()[:1], 2)

        code, line = self.run_main("status")
        self.assertEqual(code, 0)
        self.assertIn("20/20 searches, 40/20 new jobs", line)

    def test_a_run_that_ran_every_search_may_end_short_of_the_target(self) -> None:
        self.log_searches(self.planned_keys(), 0)

        self.assertEqual(self.run_main("status")[0], 0)

    def test_refuses_files_outside_the_job_search_folder(self) -> None:
        for command, option in (("plan", "--preferences"), ("status", "--log"), ("log", "--log")):
            with self.subTest(command=command, option=option):
                code, printed = self.run_main(command, option, "../outside.json")

                self.assertEqual(code, 2)
                self.assertIn("Expected a path inside", printed)
        self.assertFalse((self.folder.parent / "outside.json").exists())


if __name__ == "__main__":
    unittest.main()
