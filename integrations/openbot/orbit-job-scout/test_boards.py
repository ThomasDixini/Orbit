"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-scout"""

from __future__ import annotations

import doctest
import unittest

import boards
from boards import (
    MAX_DESCRIPTION,
    html_to_text,
    read_ashby,
    read_greenhouse,
    read_lever,
    read_remotive,
    salary,
    work_mode_from_text,
)

GREENHOUSE_ANSWER = {
    "jobs": [
        {
            "id": 8955474002,
            "title": " Backend Engineer (.NET) ",
            "company_name": "GitLab",
            "absolute_url": "https://job-boards.greenhouse.io/gitlab/jobs/8955474002",
            "location": {"name": "Remote, Brazil"},
            "first_published": "2026-12-08T19:03:42-05:00",
            "updated_at": "2026-12-09T10:55:24-05:00",
            "language": "en",
            "content": "&lt;p&gt;You will build &lt;strong&gt;C#&lt;/strong&gt; services.&lt;/p&gt;"
            "&lt;ul&gt;&lt;li&gt;Azure&lt;/li&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;/ul&gt;",
        },
        {"id": "bad id!", "title": "Ignored"},
    ]
}
LEVER_ANSWER = [
    {
        "id": "ad208490-4052-4f91-a57e-433f2d1e484b",
        "text": "Senior .NET Developer",
        "hostedUrl": "https://jobs.lever.co/acme/ad208490-4052-4f91-a57e-433f2d1e484b",
        "categories": {"location": "Lisbon, Portugal"},
        "workplaceType": "hybrid",
        "country": "pt",
        "createdAt": 1788199939703,
        "salaryRange": {"min": 50000, "max": 65000, "currency": "EUR", "interval": "per-year-salary"},
        "descriptionPlain": "Join our payments team.",
        "lists": [{"text": "Requirements", "content": "<li>C#</li><li>Kafka</li>"}],
        "additionalPlain": "English required.",
    }
]
ASHBY_ANSWER = {
    "jobs": [
        {
            "id": "7458d4e9-da2e-47bd-98cb-adfda43d42b2",
            "title": "Backend Engineer",
            "jobUrl": "https://jobs.ashbyhq.com/acme/7458d4e9-da2e-47bd-98cb-adfda43d42b2",
            "location": "Berlin",
            "workplaceType": "OnSite",
            "isRemote": False,
            "publishedAt": "2026-12-01T14:29:08.532+00:00",
            "descriptionPlain": "We use C# and Postgres.",
            "compensation": {
                "summaryComponents": [
                    {"compensationType": "Bonus", "interval": "1 YEAR", "currencyCode": "EUR"},
                    {"compensationType": "Salary", "interval": "1 YEAR", "currencyCode": "EUR",
                     "minValue": 70000, "maxValue": 90000},
                ]
            },
        }
    ]
}
REMOTIVE_ANSWER = {
    "jobs": [
        {
            "id": 2091045,
            "title": "C# Developer",
            "company_name": "Unio Digital",
            "url": "https://remotive.com/remote-jobs/software-dev/c-developer-2091045",
            "candidate_required_location": "Worldwide",
            "publication_date": "2026-12-07T01:10:52",
            "salary": "$60k - $80k",
            "description": "<p>Build APIs in <b>C#</b>.</p>",
        }
    ]
}


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(boards))
    return tests


class GreenhouseTests(unittest.TestCase):
    def test_reads_a_job_with_its_text_and_dates(self) -> None:
        [job] = read_greenhouse("gitlab", None, GREENHOUSE_ANSWER)

        self.assertEqual(job.id, "gh-8955474002")
        self.assertEqual(job.title, "Backend Engineer (.NET)")
        self.assertEqual(job.company, "GitLab")
        self.assertEqual(job.board, "greenhouse:gitlab")
        self.assertEqual(job.source, "companySite")
        self.assertEqual(job.work_mode, "remote")
        self.assertEqual(job.posted_on, "2026-12-08")
        self.assertEqual(job.language, "en")
        self.assertEqual(job.description, "You will build C# services.\n- Azure\n- SQL")

    def test_prefers_the_company_name_the_user_gave(self) -> None:
        [job] = read_greenhouse("gitlab", "GitLab Inc.", GREENHOUSE_ANSWER)

        self.assertEqual(job.company, "GitLab Inc.")

    def test_rejects_an_answer_without_a_job_list(self) -> None:
        with self.assertRaises(ValueError):
            read_greenhouse("gitlab", None, {"error": "not found"})


class LeverTests(unittest.TestCase):
    def test_reads_a_job_with_country_salary_and_lists(self) -> None:
        [job] = read_lever("acme", "Acme", LEVER_ANSWER)

        self.assertEqual(job.id, "lv-ad208490-4052-4f91-a57e-433f2d1e484b")
        self.assertEqual(job.company, "Acme")
        self.assertEqual(job.work_mode, "hybrid")
        self.assertEqual(job.country, "PT")
        self.assertEqual(job.posted_on, "2026-08-31")
        self.assertEqual(job.salary, {"min": 50000, "max": 65000, "currency": "EUR", "period": "year"})
        self.assertEqual(
            job.description, "Join our payments team.\nRequirements\n- C#\n- Kafka\nEnglish required."
        )

    def test_falls_back_to_the_slug_for_the_company(self) -> None:
        [job] = read_lever("acme", None, LEVER_ANSWER)

        self.assertEqual(job.company, "acme")


class AshbyTests(unittest.TestCase):
    def test_reads_a_job_with_its_salary_component(self) -> None:
        [job] = read_ashby("acme", "Acme", ASHBY_ANSWER)

        self.assertEqual(job.id, "ab-7458d4e9-da2e-47bd-98cb-adfda43d42b2")
        self.assertEqual(job.work_mode, "onSite")
        self.assertEqual(job.posted_on, "2026-12-01")
        self.assertEqual(job.salary, {"min": 70000, "max": 90000, "currency": "EUR", "period": "year"})
        self.assertEqual(job.description, "We use C# and Postgres.")

    def test_has_no_salary_when_only_a_bonus_is_stated(self) -> None:
        answer = {"jobs": [{"id": "u-1", "title": "Dev", "compensation": {"summaryComponents": []}}]}

        [job] = read_ashby("acme", None, answer)

        self.assertIsNone(job.salary)


class RemotiveTests(unittest.TestCase):
    def test_reads_a_remote_job_and_keeps_the_salary_text(self) -> None:
        [job] = read_remotive("c#", None, REMOTIVE_ANSWER)

        self.assertEqual(job.id, "rm-2091045")
        self.assertEqual(job.source, "other")
        self.assertEqual(job.board, "remotive:c#")
        self.assertEqual(job.work_mode, "remote")
        self.assertEqual(job.location, "Worldwide")
        self.assertEqual(job.posted_on, "2026-12-07")
        self.assertEqual(job.description, "Salary: $60k - $80k\nBuild APIs in C#.")


class TextTests(unittest.TestCase):
    def test_cuts_a_long_description(self) -> None:
        self.assertEqual(len(html_to_text("<p>" + "a" * (MAX_DESCRIPTION + 50) + "</p>")), MAX_DESCRIPTION)

    def test_reads_a_hybrid_line_before_the_remote_word(self) -> None:
        self.assertEqual(work_mode_from_text("Híbrido / remoto parcial"), "hybrid")


class SalaryTests(unittest.TestCase):
    def test_uses_one_end_for_both_when_the_other_is_missing(self) -> None:
        self.assertEqual(
            salary(None, 9000, "BRL", "per-month-salary"),
            {"min": 9000, "max": 9000, "currency": "BRL", "period": "month"},
        )

    def test_drops_a_range_it_cannot_store(self) -> None:
        self.assertIsNone(salary(90000, 70000, "EUR", "1 YEAR"))
        self.assertIsNone(salary(70000, 90000, "euros", "1 YEAR"))
        self.assertIsNone(salary(70000, 90000, "EUR", "per-week-salary"))
        self.assertIsNone(salary(0, 200_000_000, "EUR", "1 YEAR"))


if __name__ == "__main__":
    unittest.main()
