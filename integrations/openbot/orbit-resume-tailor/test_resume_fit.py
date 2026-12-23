"""Run with: python -m unittest discover -s integrations/openbot/orbit-resume-tailor"""

from __future__ import annotations

import dataclasses
import doctest
import unittest

import resume_fit
from resume_content import Bullet, Entry, Resume, TailoringError
from resume_fit import Posting, Stretch, check_fit, gaps, mentions


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(resume_fit))
    return tests


SUPPORT = "Investigated production incidents with logs and SQL Server queries, fixing the root cause."
SPEED = "Cut a 900 thousand row SQL Server query from 15s to 1s with indexes."
APIS = "Built the C# REST APIs that connect the ERP to outside systems."
POSTING = Posting(
    "Support Engineer", ("C#", "SQL Server", "REST APIs"), ("Kafka",), ("Own level 3 support", "Tune queries")
)


def resume(summary: str, *bullets: str, stack: tuple[str, ...] = ("C#", "SQL Server")) -> Resume:
    entry = Entry("acme", "Developer at Acme", tuple(Bullet(f"b{i}", text) for i, text in enumerate(bullets)))
    return Resume({}, summary, (entry,), "Stack:", stack, (), ("BSc",))


BASE = resume(
    "Backend developer with C# and SQL Server.",
    "Built **REST APIs** for the sales and billing modules.",
    "Optimized queries over 900 thousand rows, from 15s to 1s, by creating indexes.",
    "Analysed and corrected production problems using logs.",
)
FITTING = resume("C# engineer for critical systems: SQL Server tuning, REST APIs and support.", SUPPORT, SPEED, APIS)


def problems_of(
    tailored: Resume, posting: Posting = POSTING, others: dict[str, list[str]] | None = None, *stretches: Stretch
) -> str:
    try:
        check_fit(BASE, tailored, posting, others or {}, stretches)
    except TailoringError as error:
        return str(error)
    return ""


class CheckFitTests(unittest.TestCase):
    def test_accepts_a_resume_written_for_the_posting_and_returns_its_gaps(self) -> None:
        self.assertEqual(check_fit(BASE, FITTING, POSTING, {"li-2": ["Something else."]}), ["Kafka"])

    def test_refuses_bullets_copied_or_barely_touched(self) -> None:
        touched = "Built REST APIs for the sales and billing **modules**."
        copied = resume(FITTING.summary, touched, *[bullet.text for bullet in BASE.experience[0].bullets[1:]])

        problems = problems_of(copied)

        self.assertIn("3 of 3 bullets copy the base resume", problems)
        self.assertIn("a leading bullet copies the base resume", problems)

    def test_refuses_the_base_summary(self) -> None:
        self.assertIn("summary is the base one", problems_of(dataclasses.replace(FITTING, summary=BASE.summary)))

    def test_refuses_a_summary_that_ignores_the_must_have_skills(self) -> None:
        vague = dataclasses.replace(FITTING, summary="Curious engineer who likes hard problems and good teams.")

        self.assertIn("the summary names only []", problems_of(vague))

    def test_refuses_a_known_must_have_left_only_in_the_stack(self) -> None:
        summary = "C# engineer for critical systems, from REST APIs to production support."
        without_sql = resume(summary, SUPPORT.replace("SQL Server ", ""), SPEED.replace("SQL Server ", ""), APIS)

        self.assertIn("only in the stack: ['SQL Server']", problems_of(without_sql))

    def test_accepts_a_skill_not_used_yet_when_real_work_is_said_to_lead_to_it(self) -> None:
        bridged = resume(FITTING.summary, SUPPORT, SPEED, APIS + " The same concepts apply to Kafka.")
        stretch = Stretch("Kafka", "REST APIs", "both move data between systems")

        self.assertEqual(problems_of(bridged, POSTING, None, stretch), "")
        self.assertIn('claims work with "Kafka"', problems_of(bridged))

    def test_a_stretch_does_not_let_a_bullet_claim_the_work(self) -> None:
        claimed = resume(FITTING.summary, SUPPORT, SPEED, APIS + " Ran Kafka in production.")

        problems = problems_of(claimed, POSTING, None, Stretch("Kafka", "REST APIs", "close"))

        self.assertIn('claims work with "Kafka"', problems)

    def test_refuses_a_stretch_from_a_skill_the_base_does_not_show(self) -> None:
        self.assertIn('received from "Docker"', problems_of(FITTING, POSTING, None, Stretch("Kafka", "Docker", "x")))

    def test_refuses_a_summary_claiming_a_skill_the_base_does_not_show(self) -> None:
        claimed = dataclasses.replace(FITTING, summary=FITTING.summary + " Kafka specialist.")

        self.assertIn('claims work with "Kafka"', problems_of(claimed))

    def test_refuses_a_bullet_claiming_work_the_base_does_not_show(self) -> None:
        invented = resume(FITTING.summary, SUPPORT, SPEED, APIS + " Events went through Kafka.")

        self.assertIn('claims work with "Kafka"', problems_of(invented))

    def test_refuses_the_same_resume_for_two_jobs(self) -> None:
        self.assertIn("written for li-2", problems_of(FITTING, others={"li-2": [SUPPORT, SPEED]}))

    def test_asks_for_the_job_page_when_the_posting_says_too_little(self) -> None:
        bare = Posting("Dev", (".NET",), (), ())

        self.assertIn("open the job page", problems_of(FITTING, bare))


class SkillTests(unittest.TestCase):
    def test_knows_a_skill_by_its_name_in_the_other_language(self) -> None:
        self.assertTrue(mentions("Arquitetura de **microsserviços**", "Microservices"))

    def test_a_tool_shows_its_general_skill_but_not_a_sibling(self) -> None:
        self.assertTrue(mentions("Login com JWT", "Autenticação"))
        self.assertFalse(mentions("Login com JWT", "OAuth"))
        self.assertFalse(mentions("Dados em PostgreSQL", "SQL Server"))

    def test_gaps_are_the_posting_skills_the_base_does_not_show(self) -> None:
        self.assertEqual(gaps(BASE, POSTING), ["Kafka"])


if __name__ == "__main__":
    unittest.main()
