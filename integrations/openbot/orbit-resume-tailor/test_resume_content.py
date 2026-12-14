"""Run with: python -m unittest discover -s integrations/openbot/orbit-resume-tailor"""

from __future__ import annotations

import unittest

from resume_content import Bullet, Entry, Resume, Tailoring, TailoringError, tailor, visible_text


def base_resume() -> Resume:
    job = Entry(
        "acme",
        "Backend Developer at Acme: 2022 - now",
        (
            Bullet("acme-sql", "Cut query time from **15s** to 1s with indexes."),
            Bullet("acme-apis", "Built **REST APIs** for billing."),
            Bullet("acme-support", "Fixed production issues using logs."),
        ),
    )
    project = Entry("shop", "Shop | Freelance", (Bullet("shop-pay", "Integrated payments."),), url="https://shop.test")
    return Resume(
        {"summary": "Goal", "experience": "Experience", "projects": "Projects", "education": "Education"},
        "Backend developer with C# and SQL Server.",
        (job,),
        "Stack:",
        ("C#", "SQL Server", "Redis"),
        (project,),
        ("**BSc** in Computer Science",),
    )


def tailoring(**changes: object) -> Tailoring:
    values: dict[str, object] = {
        "job_id": "li-1",
        "company": "Globex",
        "summary": "",
        "experience": ({"id": "acme", "bullets": [{"from": "acme-apis"}, {"from": "acme-sql"}]},),
        "tech_stack": ("SQL Server", "C#"),
        "projects": (),
    }
    values.update(changes)
    return Tailoring(**values)  # type: ignore[arg-type]


class TailorTests(unittest.TestCase):
    def test_keeps_the_chosen_bullets_in_the_chosen_order(self) -> None:
        resume = tailor(base_resume(), tailoring())

        self.assertEqual([b.id for b in resume.experience[0].bullets], ["acme-apis", "acme-sql"])

    def test_keeps_headings_and_education_from_the_base(self) -> None:
        resume = tailor(base_resume(), tailoring())

        self.assertEqual(
            (resume.experience[0].heading, resume.education),
            ("Backend Developer at Acme: 2022 - now", ("**BSc** in Computer Science",)),
        )

    def test_uses_a_rephrased_bullet_that_keeps_the_numbers(self) -> None:
        choice = {"id": "acme", "bullets": [{"from": "acme-sql", "text": "Reduced query time from 15s to 1s."}]}

        resume = tailor(base_resume(), tailoring(experience=(choice,)))

        self.assertEqual(resume.experience[0].bullets[0].text, "Reduced query time from 15s to 1s.")

    def test_rejects_a_bullet_with_a_new_number(self) -> None:
        choice = {"id": "acme", "bullets": [{"from": "acme-sql", "text": "Cut query time from 30s to 1s."}]}
        base, broken = base_resume(), tailoring(experience=(choice,))

        with self.assertRaisesRegex(TailoringError, r"\['30'\]"):
            tailor(base, broken)

    def test_adds_a_new_bullet_written_for_the_posting(self) -> None:
        choice = {"id": "acme", "bullets": [{"from": "acme-apis"}, {"text": "Deployed services with **Kubernetes**."}]}

        resume = tailor(base_resume(), tailoring(experience=(choice,)))

        self.assertEqual(
            [(b.id, b.text) for b in resume.experience[0].bullets][1],
            ("acme-new-2", "Deployed services with **Kubernetes**."),
        )

    def test_rejects_a_new_bullet_with_a_number(self) -> None:
        choice = {"id": "acme", "bullets": [{"text": "Cut costs by 30% with Kubernetes."}]}
        base, broken = base_resume(), tailoring(experience=(choice,))

        with self.assertRaisesRegex(TailoringError, r"\['30'\]"):
            tailor(base, broken)

    def test_rejects_a_bullet_with_neither_from_nor_text(self) -> None:
        base, broken = base_resume(), tailoring(experience=({"id": "acme", "bullets": [{}]},))

        with self.assertRaisesRegex(TailoringError, "neither"):
            tailor(base, broken)

    def test_rejects_a_bullet_of_another_entry(self) -> None:
        choice = {"id": "acme", "bullets": [{"from": "shop-pay"}]}
        base, broken = base_resume(), tailoring(experience=(choice,))

        with self.assertRaisesRegex(TailoringError, "shop-pay"):
            tailor(base, broken)

    def test_rejects_an_unknown_job(self) -> None:
        choice = {"id": "initech", "bullets": [{"from": "acme-sql"}]}
        base, broken = base_resume(), tailoring(experience=(choice,))

        with self.assertRaisesRegex(TailoringError, "initech"):
            tailor(base, broken)

    def test_rejects_leaving_out_a_job(self) -> None:
        base, broken = base_resume(), tailoring(experience=())

        with self.assertRaisesRegex(TailoringError, "acme"):
            tailor(base, broken)

    def test_allows_leaving_out_a_project(self) -> None:
        resume = tailor(base_resume(), tailoring(projects=()))

        self.assertEqual(resume.projects, ())

    def test_accepts_a_skill_outside_the_base_stack(self) -> None:
        resume = tailor(base_resume(), tailoring(tech_stack=("C#", "Kubernetes")))

        self.assertEqual(resume.tech_stack, ("C#", "Kubernetes"))

    def test_rejects_an_empty_stack(self) -> None:
        base, broken = base_resume(), tailoring(tech_stack=())

        with self.assertRaisesRegex(TailoringError, "non-empty"):
            tailor(base, broken)

    def test_accepts_a_rephrased_bullet_that_names_a_posting_technology(self) -> None:
        choice = {"id": "acme", "bullets": [{"from": "acme-apis", "text": "Built **REST APIs** on Kubernetes for billing."}]}

        resume = tailor(base_resume(), tailoring(experience=(choice,)))

        self.assertIn("Kubernetes", resume.experience[0].bullets[0].text)

    def test_accepts_the_stack_in_another_case(self) -> None:
        resume = tailor(base_resume(), tailoring(tech_stack=("redis",)))

        self.assertEqual(resume.tech_stack, ("redis",))

    def test_rejects_a_summary_with_a_number_found_nowhere_in_the_base(self) -> None:
        base, broken = base_resume(), tailoring(summary="Backend developer with 8 years of C#.")

        with self.assertRaisesRegex(TailoringError, r"\['8'\]"):
            tailor(base, broken)

    def test_falls_back_to_the_base_summary(self) -> None:
        resume = tailor(base_resume(), tailoring(summary=""))

        self.assertEqual(resume.summary, "Backend developer with C# and SQL Server.")

    def test_rejects_a_resume_that_grows_past_the_page(self) -> None:
        long_text = "Built REST APIs for billing, " * 12
        choice = {"id": "acme", "bullets": [{"from": "acme-apis", "text": long_text}]}
        base, broken = base_resume(), tailoring(experience=(choice,))

        with self.assertRaisesRegex(TailoringError, "one page"):
            tailor(base, broken)


class VisibleTextTests(unittest.TestCase):
    def test_drops_bold_markers_and_keeps_link_labels(self) -> None:
        self.assertEqual(visible_text("**Bold** and [label](https://x.test)"), "Bold and label")


if __name__ == "__main__":
    unittest.main()
