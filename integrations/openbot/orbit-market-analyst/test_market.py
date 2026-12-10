"""Run with: python -m unittest discover -s integrations/openbot/orbit-market-analyst"""

from __future__ import annotations

import doctest
import unittest
from typing import Any

import market
from market import in_region, merge_duplicates, pairs, pay_bands, priorities, ranking, share_change, skills_of


def posting(**overrides: Any) -> dict[str, Any]:
    """A posting as GET /job-postings answers it, with sensible values the test can override."""
    base: dict[str, Any] = {
        "id": "li-1",
        "title": "Backend Developer",
        "company": "Acme",
        "source": "linkedIn",
        "workMode": "remote",
        "seniority": "mid",
        "country": "BR",
        "language": "pt",
        "url": None,
        "summary": "",
        "salary": None,
        "requirements": [{"name": "C#", "level": "required"}],
        "seenOn": "2026-12-01",
        "duplicateKey": "acme|backend developer",
    }
    return {**base, **overrides}


def requirements(*names: str, level: str = "required") -> list[dict[str, str]]:
    return [{"name": name, "level": level} for name in names]


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(market))
    return tests


class SampleTests(unittest.TestCase):
    def test_counts_a_job_seen_on_two_sites_once_with_the_skills_of_both(self) -> None:
        on_linkedin = posting(id="li-1", requirements=requirements("C#") + requirements("Azure", level="desired"))
        on_greenhouse = posting(id="gh-1", requirements=requirements("azure") + requirements("Docker", level="desired"))

        [job] = merge_duplicates([on_linkedin, on_greenhouse])

        self.assertEqual(job["id"], "li-1")
        self.assertEqual(
            job["requirements"],
            requirements("C#", "Azure") + requirements("Docker", level="desired"),
        )

    def test_takes_the_salary_and_seniority_only_a_later_copy_states(self) -> None:
        pay = {"min": 9000, "max": 12000, "currency": "BRL", "period": "month"}
        bare = posting(id="gh-1", seniority="unspecified", salary=None)
        detailed = posting(id="li-1", seniority="mid", salary=pay)

        [job] = merge_duplicates([bare, detailed])

        self.assertEqual((job["id"], job["seniority"], job["salary"]), ("gh-1", "mid", pay))

    def test_splits_brazil_from_abroad(self) -> None:
        brazil, abroad = posting(id="a", country="BR"), posting(id="b", country="PT")

        self.assertEqual(in_region([brazil, abroad], "brazil"), [brazil])
        self.assertEqual(in_region([brazil, abroad], "abroad"), [abroad])
        self.assertEqual(in_region([brazil, abroad], "all"), [brazil, abroad])


class RankingTests(unittest.TestCase):
    def test_orders_by_postings_then_required_then_name(self) -> None:
        postings = [
            posting(requirements=requirements("C#", "SQL") + requirements("Docker", level="desired")),
            posting(requirements=requirements("C#", "Docker")),
            posting(requirements=requirements("Azure")),
        ]

        skills = ranking(postings, {"c#"})

        self.assertEqual([skill.name for skill in skills], ["C#", "Docker", "Azure", "SQL"])
        self.assertEqual((skills[1].required_in, skills[1].desired_in), (1, 1))
        self.assertTrue(skills[0].owned)
        self.assertFalse(skills[1].owned)

    def test_counts_one_skill_however_it_is_spelled(self) -> None:
        postings = [
            posting(requirements=requirements("ASP.NET Core")),
            posting(requirements=requirements("asp.net  core")),
        ]

        [skill] = ranking(postings, set())

        self.assertEqual((skill.name, skill.jobs), ("ASP.NET Core", 2))

    def test_counts_a_skill_listed_twice_in_one_posting_once_as_required(self) -> None:
        skills = skills_of(posting(requirements=requirements("SQL", level="desired") + requirements("sql")))

        self.assertEqual(skills, {"sql": ("SQL", "required")})

    def test_puts_the_heaviest_missing_skill_first(self) -> None:
        postings = [
            posting(requirements=requirements("Kafka", level="desired")),
            posting(requirements=requirements("Kafka", level="desired") + requirements("AWS")),
            posting(requirements=requirements("C#")),
        ]

        missing = priorities(ranking(postings, {"c#"}))

        self.assertEqual([(skill.name, skill.weight) for skill in missing], [("AWS", 2), ("Kafka", 2)])


class PairsTests(unittest.TestCase):
    def test_counts_the_skills_that_come_together(self) -> None:
        postings = [
            posting(requirements=requirements("SQL", "C#", "Docker")),
            posting(requirements=requirements("C#", "SQL")),
        ]

        self.assertEqual(pairs(postings), [("C#", "SQL", 2), ("C#", "Docker", 1), ("Docker", "SQL", 1)])


class PayTests(unittest.TestCase):
    def test_groups_the_pay_by_currency_period_and_seniority(self) -> None:
        brl = {"currency": "BRL", "period": "month"}
        postings = [
            posting(seniority="senior", salary={**brl, "min": 14000, "max": 18000}),
            posting(seniority="mid", salary={**brl, "min": 8000, "max": 10000}),
            posting(seniority="mid", salary={**brl, "min": 10000, "max": 14000}),
            posting(seniority="mid", salary={**brl, "min": 9000, "max": 9000}),
            posting(seniority="senior", salary=None),
            posting(seniority="senior", salary={"currency": "USD", "period": "year", "min": 120000, "max": 150000}),
        ]

        bands = pay_bands(postings)

        self.assertEqual(
            [(band.currency, band.seniority, band.count, band.median, band.lowest, band.highest) for band in bands],
            [("BRL", "mid", 3, 9000, 8000, 14000), ("BRL", "senior", 1, 16000, 14000, 18000),
             ("USD", "senior", 1, 135000, 120000, 150000)],
        )


class ShareChangeTests(unittest.TestCase):
    def test_has_no_change_without_a_previous_period(self) -> None:
        now = ranking([posting()], set())

        self.assertIsNone(share_change("c#", now, 1, [], 0))

    def test_measures_a_falling_share(self) -> None:
        now = ranking([posting(), posting(requirements=requirements("Go"))], set())
        before = ranking([posting()], set())

        self.assertEqual(share_change("c#", now, 2, before, 1), -0.5)


if __name__ == "__main__":
    unittest.main()
