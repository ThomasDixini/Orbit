"""Run with: python -m unittest discover -s integrations/openbot/orbit-career-radar"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

import radar_counts
import radar_fetch
import radar_report
import radar_taxonomy
from radar_files import Count, Posting, RadarError, RadarFolder
from radar_stats import RoleStats, new_titles, role_stats
from radar_taxonomy import Taxonomy


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(radar_taxonomy))
    tests.addTests(doctest.DocTestSuite(radar_fetch))
    return tests


class FakeHackerNews:
    """Answers the thread search and each thread from memory, and remembers the addresses asked."""

    def __init__(self, titles: dict[str, str]) -> None:
        self.titles = titles
        self.asked: list[str] = []

    def __call__(self, url: str) -> dict[str, object]:
        self.asked.append(url)
        if url == radar_fetch.STORIES:
            return {"hits": [{"objectID": key, "title": title} for key, title in self.titles.items()]}
        story = url.rsplit("/", 1)[1]
        return {"children": [{"id": f"{story}0", "text": "Acme | AI Engineer<p>Python &amp; LLM"}, {"id": 1}]}


def posting(number: int, month: str, header: str, text: str = "") -> Posting:
    return Posting(id=str(number), month=month, header=header, text=f"{header} {text}")


MONTHS = {
    "2026-08": [posting(1, "2026-08", "Old | Backend Engineer"), posting(2, "2026-08", "Old | Backend Engineer")],
    "2026-09": [posting(3, "2026-09", "A | AI Engineer | REMOTE (worldwide)", "Python LLM React")],
    "2026-10": [posting(4, "2026-10", "B | AI Engineer | REMOTE (US)", "Python React")],
    "2026-11": [posting(5, "2026-11", "C | Context Engineer"), posting(6, "2026-11", "D | Context Engineer"),
                posting(7, "2026-11", "E | Context Engineer")],
}


class RadarTest(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = RadarFolder(Path(temporary.name) / "radar")

    def run_script(self, script, argv: list[str], *extra) -> tuple[int, str]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = script.main(argv, self.folder, *extra)
        return code, output.getvalue()

    def save(self) -> None:
        for month, postings in MONTHS.items():
            self.folder.save_month(month, postings)


class FetchTests(RadarTest):
    TITLES = {"2": "Ask HN: Who is hiring? (December 2026)", "1": "Ask HN: Who is hiring? (November 2026)",
              "9": "Ask HN: Who wants to be hired? (December 2026)"}

    def test_saves_each_thread_as_a_month_of_postings(self) -> None:
        code, output = self.run_script(radar_fetch, [], FakeHackerNews(self.TITLES))

        self.assertEqual((code, json.loads(output)), (0, {"months": {"2026-12": 1, "2026-11": 1}}))
        self.assertEqual(self.folder.months()["2026-12"][0]["text"], "Acme | AI Engineer Python & LLM")

    def test_fetches_again_only_the_newest_month(self) -> None:
        self.run_script(radar_fetch, [], FakeHackerNews(self.TITLES))
        news = FakeHackerNews(self.TITLES)

        self.run_script(radar_fetch, [], news)

        self.assertEqual([url.rsplit("/", 1)[1] for url in news.asked[1:]], ["2"])

    def test_reports_when_no_thread_is_found(self) -> None:
        code, output = self.run_script(radar_fetch, [], FakeHackerNews({}))

        self.assertEqual(code, 2)
        self.assertIn("found none", json.loads(output)["error"])


class StatsTests(unittest.TestCase):
    def test_compares_the_last_three_months_with_the_earlier_ones(self) -> None:
        [role] = role_stats(MONTHS, Taxonomy(), {"react"})

        self.assertEqual((role.name, role.postings, role.earlier_share, role.open_abroad), ("AI Engineer", 2, 0, 1))
        self.assertAlmostEqual(role.share, 0.4)

    def test_weighs_the_fit_by_how_often_each_skill_is_asked(self) -> None:
        [role] = role_stats(MONTHS, Taxonomy(), {"react"})

        self.assertAlmostEqual(role.fit, 1.0 / 2.5)
        self.assertEqual(role.verdict, "dá para mirar")

    def test_lists_titles_no_role_covers(self) -> None:
        self.assertEqual(new_titles(MONTHS, Taxonomy()), [("Context Engineer", 3)])

    def test_counts_a_role_the_user_added(self) -> None:
        roles = role_stats(MONTHS, Taxonomy({"Context Engineer": ["context engineer"]}), set())

        self.assertEqual(roles[0].name, "Context Engineer")

    def test_names_each_verdict(self) -> None:
        verdicts = [RoleStats("r", 1, 1, None, 0, skills).verdict
                    for skills in ([], [("a", 1.0, True)], [("a", 1.0, False)])]

        self.assertEqual(verdicts, ["sem skills suficientes", "você já se aplica", "distante"])


class ReportTests(RadarTest):
    def test_writes_the_report_with_fit_and_search_counts(self) -> None:
        self.save()
        owned = self.folder.root / "owned.json"
        owned.write_text(json.dumps([{"name": "React"}]), encoding="utf-8")
        for day, count in (("2026-11-01", "10"), ("2026-12-01", "30")):
            self.run_script(radar_counts, ["--role", "AI Engineer", "--where", "Brasil", "--count", count,
                                           "--day", day])

        code, output = self.run_script(radar_report, ["--owned", str(owned)])

        self.assertEqual(code, 0)
        self.assertIn("| AI Engineer | 2 | 40% | subiu 40 p.p. | 1 | 40%: dá para mirar |", output)
        self.assertIn("| Brasil | AI Engineer | 30 | 10 | 2026-12-01 |", output)
        self.assertEqual((self.folder.root / "report.md").read_text(encoding="utf-8") + "\n", output)

    def test_says_to_fetch_first(self) -> None:
        code, output = self.run_script(radar_report, [])

        self.assertEqual(code, 2)
        self.assertIn("run radar_fetch.py first", json.loads(output)["error"])

    def test_describes_the_movement_of_a_role(self) -> None:
        moves = [radar_report.trend(RoleStats("r", 1, 0.1, earlier, 0, [])) for earlier in (None, 0.1, 0.2)]

        self.assertEqual(moves, ["sem histórico", "estável", "caiu 10 p.p."])


class CountTests(RadarTest):
    def test_refuses_a_negative_count(self) -> None:
        with self.assertRaises(RadarError):
            radar_counts.count_of("AI Engineer", "Brasil", -1, date(2026, 12, 1))
        code, _ = self.run_script(radar_counts, ["--role", " ", "--where", "Brasil", "--count", "1"])

        self.assertEqual((code, self.folder.counts()), (2, []))

    def test_keeps_the_reading(self) -> None:
        self.run_script(radar_counts, ["--role", "FDE", "--where", "Remote", "--count", "5", "--day", "2026-12-11"])

        self.assertEqual(self.folder.counts(), [Count(role="FDE", where="Remote", count=5, day="2026-12-11")])


if __name__ == "__main__":
    unittest.main()
