"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import unittest
from datetime import date

import content_report
from activity import Entry
from content_report import Window, build_report, main
from test_activity import LinkedInFolderOnDisk

WINDOW = Window.ending(date(2026, 12, 9), 90)


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(content_report))
    return tests


def post(post_id: str, scheduled_for: str, pillar: str = "Backend", format: str = "text") -> Entry:
    """A post as activity.py records it."""
    return Entry(
        kind="post", target=post_id, day=scheduled_for[:10], at=f"{scheduled_for[:10]}T07:00:00-03:00",
        text=f"Primeira linha de {post_id}\nResto", scheduledFor=scheduled_for, pillar=pillar, format=format,
    )


def reading(post_id: str, day: str, impressions: int, reactions: int, comments: int = 0, reposts: int = 0) -> Entry:
    """A reading of a post's numbers."""
    return Entry(
        kind="metrics", target=post_id, day=day, at=f"{day}T09:00:00-03:00", impressions=impressions,
        reactions=reactions, comments=comments, reposts=reposts,
    )


def action(kind: str, day: str) -> Entry:
    """A comment, reply or reaction of the agent."""
    return Entry(kind=kind, target=f"https://www.linkedin.com/feed/update/urn:li:activity:{day}", day=day, at=day)


def profile(day: str, views: int, appearances: int) -> Entry:
    """A reading of the profile."""
    return Entry(
        kind="profile", target="profile", day=day, at=f"{day}T09:00:00-03:00", profileViews=views,
        searchAppearances=appearances,
    )


ENTRIES = [
    post("2026-11-03-filas", "2026-11-03T08:30", pillar="Arquitetura"),
    reading("2026-11-03-filas", "2026-11-05", 400, 4),
    reading("2026-11-03-filas", "2026-11-12", 1000, 20, 8, 2),
    post("2026-11-05-minimal-apis", "2026-11-05T19:00"),
    reading("2026-11-05-minimal-apis", "2026-11-12", 2000, 30, 6, 4),
    post("2026-11-10-carrossel", "2026-11-10T13:00", format="document"),
    reading("2026-11-10-carrossel", "2026-11-17", 500, 5),
    post("2026-12-08-sem-leitura", "2026-12-08T08:30"),
    post("2026-12-01-esquecido", "2026-12-01T08:30"),
    post("2026-08-01-antigo", "2026-08-01T08:30"),
    reading("2026-08-01-antigo", "2026-08-10", 9000, 900),
    action("comment", "2026-12-01"), action("comment", "2026-12-02"), action("reply", "2026-12-02"),
    action("reaction", "2026-12-03"), action("comment", "2026-08-01"),
    profile("2026-11-01", 40, 12), profile("2026-12-01", 85, 40),
]


def section(report: str, title: str) -> str:
    """The lines of one report section, from its title to the next one."""
    start = report.index(f"## {title}")
    end = report.find("\n## ", start + 1)
    return report[start:] if end == -1 else report[start:end]


class BuildReportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.report = build_report(ENTRIES, WINDOW)

    def test_titles_the_report_with_its_window(self) -> None:
        self.assertTrue(self.report.startswith("# LinkedIn: 11/09/2026 a 09/12/2026\n"))

    def test_sums_up_the_posts_and_the_engagement_of_the_window(self) -> None:
        summary = section(self.report, "Resumo")

        self.assertIn("- Posts: 5 (3 com métricas)", summary)
        self.assertIn("- Impressões: 3.500 · engajamento mediano: 2,0%", summary)
        self.assertIn("- Comentários: 2 · respostas: 1 · reações: 1", summary)
        self.assertIn("Com menos de 5 posts com métricas", summary)

    def test_ranks_the_posts_by_reach_in_their_last_reading(self) -> None:
        rows = section(self.report, "Posts").splitlines()[4:]

        self.assertEqual([row.split(" | ")[1] for row in rows], [
            "Primeira linha de 2026-11-05-minimal-apis", "Primeira linha de 2026-11-03-filas",
            "Primeira linha de 2026-11-10-carrossel",
        ])
        first_row = (
            "| 03/11/2026 | Primeira linha de 2026-11-03-filas | Arquitetura | Texto | 1.000 | 20 | 8 | 2 | 3,0% | 0 |"
        )
        self.assertIn(first_row, self.report)

    def test_compares_the_medians_of_each_pillar(self) -> None:
        pillars = section(self.report, "Por pilar")

        self.assertIn("| Arquitetura | 1 | 3,0% | 1.000 |", pillars)
        self.assertIn("| Backend | 2 | 1,5% | 1.250 |", pillars)
        self.assertLess(pillars.index("Arquitetura"), pillars.index("Backend"))

    def test_compares_formats_weekdays_and_times_of_day(self) -> None:
        self.assertIn("| Documento | 1 | 1,0% | 500 |", section(self.report, "Por formato"))
        self.assertIn("| terça | 2 | 2,0% | 750 |", section(self.report, "Por dia da semana"))
        self.assertIn("| noite (depois das 18h) | 1 | 2,0% | 2.000 |", section(self.report, "Por horário"))

    def test_lists_the_posts_old_enough_to_have_numbers(self) -> None:
        missing = section(self.report, "Sem métricas")

        self.assertIn("- 01/12/2026: Primeira linha de 2026-12-01-esquecido (`2026-12-01-esquecido`)", missing)
        self.assertNotIn("sem-leitura", missing)

    def test_shows_the_readings_of_the_profile(self) -> None:
        self.assertIn("| 01/12/2026 | 85 | 40 |", section(self.report, "Perfil"))

    def test_shows_what_a_post_that_broke_out_is_made_of(self) -> None:
        viral = {**post("2026-12-05-viral", "2026-12-05T08:00"), "text": "Vocês viram isso?\nE agora?"}

        numbers = {**reading("2026-12-05-viral", "2026-12-06", 24000, 90), "profileViews": 15}

        report = build_report([*ENTRIES, viral, numbers], WINDOW)

        row = next(line for line in section(report, "Posts que estouraram").splitlines() if "24.000" in line)
        self.assertIn("| pergunta | curto (até 600) | termina com pergunta | sábado, 8h | 15 |", row)
        self.assertNotIn("Posts que estouraram", self.report)

    def test_counts_each_recruiter_once_against_the_month_before(self) -> None:
        def contact(link: str, day: str) -> Entry:
            return Entry(kind="recruiter", target=link, day=day, at=day, topic="Backend, Acme", angle="busca")

        contacts = [contact("a", "2026-10-20"), contact("b", "2026-12-01"), contact("b", "2026-12-02")]

        recruiters = section(build_report([*ENTRIES, *contacts], WINDOW), "Recrutadores que te procuraram")

        self.assertIn("- Últimos 30 dias: 1 · 30 dias anteriores: 1", recruiters)
        self.assertIn("| 01/12/2026 | Backend, Acme | busca |", recruiters)

    def test_reports_an_empty_log(self) -> None:
        report = build_report([], WINDOW)

        self.assertIn("- Posts: 0 (0 com métricas)", report)
        self.assertIn("Nenhuma leitura do perfil no período.", report)
        self.assertNotIn("## Por pilar", report)


def trend(link_id: str, day: str, topic: str, reactions: int, comments: int) -> Entry:
    """A trending post the agent saw."""
    return Entry(
        kind="trend", target=f"https://www.linkedin.com/feed/update/urn:li:activity:{link_id}", day=day,
        at=f"{day}T09:00:00-03:00", topic=topic, angle="um erro e a lição", reactions=reactions, comments=comments,
    )


def sourced(entry: Entry, source: str) -> Entry:
    """A post with the origin of its topic."""
    return Entry(**{**entry, "topicSource": source})  # type: ignore[typeddict-item]


BEFORE_AND_AFTER = [
    post("2026-11-03-a", "2026-11-03T08:30"), reading("2026-11-03-a", "2026-11-06", 1000, 20),
    post("2026-11-10-b", "2026-11-10T08:30"), reading("2026-11-10-b", "2026-11-13", 1000, 20),
    sourced(post("2026-12-01-c", "2026-12-01T08:30", format="image"), "trend"),
    reading("2026-12-01-c", "2026-12-04", 2000, 80),
    sourced(post("2026-12-03-d", "2026-12-03T08:30"), "ideas"), reading("2026-12-03-d", "2026-12-06", 1000, 10),
    profile("2026-11-20", 50, 10), profile("2026-12-08", 100, 10),
    trend("111", "2026-12-02", "Minimal APIs", 300, 20), trend("222", "2026-12-02", "Filas", 900, 100),
    trend("111", "2026-12-05", "Minimal APIs", 500, 40),
]


class ComparisonTests(unittest.TestCase):
    def setUp(self) -> None:
        self.report = build_report(BEFORE_AND_AFTER, WINDOW, since="2026-11-30")

    def test_compares_the_posts_before_and_since_the_cut(self) -> None:
        comparison = section(self.report, "Antes e depois de 30/11/2026")

        self.assertIn("| Engajamento mediano (2 antes, 2 depois) | 2,0% | 2,5% | melhorou |", comparison)
        self.assertIn("| Impressões medianas | 1.000 | 1.500 | melhorou |", comparison)

    def test_compares_the_profile_as_last_read_on_each_side(self) -> None:
        comparison = section(self.report, "Antes e depois de 30/11/2026")

        self.assertIn("| Visualizações do perfil | 50 | 100 | melhorou |", comparison)
        self.assertIn("| Aparições em pesquisas | 10 | 10 | igual |", comparison)

    def test_warns_that_few_posts_make_the_verdict_a_hint(self) -> None:
        self.assertIn("Com menos de 5 posts de um dos lados", section(self.report, "Antes e depois de 30/11/2026"))

    def test_says_what_is_missing_when_a_side_has_no_posts(self) -> None:
        report = build_report(BEFORE_AND_AFTER, WINDOW, since="2026-12-20")

        self.assertIn("Faltam posts com métricas dos dois lados: 4 antes, 0 depois.", report)

    def test_has_no_comparison_without_a_cut(self) -> None:
        self.assertNotIn("Antes e depois", build_report(BEFORE_AND_AFTER, WINDOW))

    def test_compares_the_posts_by_where_their_topic_came_from(self) -> None:
        origins = section(self.report, "Por origem do tema")

        self.assertIn("| Tendência | 1 | 4,0% | 2.000 |", origins)
        self.assertIn("| Ideias do usuário | 1 | 1,0% | 1.000 |", origins)
        self.assertIn("| Sem origem registrada | 2 | 2,0% | 1.000 |", origins)

    def test_lists_the_trending_posts_with_their_last_numbers(self) -> None:
        trends = section(self.report, "Em alta na sua área").splitlines()

        self.assertEqual(len(trends), 6)
        self.assertIn("| 02/12/2026 | Filas | um erro e a lição | 900 | 100 |", trends[4])
        self.assertIn("| 05/12/2026 | Minimal APIs | um erro e a lição | 500 | 40 |", trends[5])


class MainTests(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = LinkedInFolderOnDisk()
        self.addCleanup(self.disk.close)

    def test_prints_the_report_of_the_folder_log(self) -> None:
        self.disk.write("activity.jsonl", "\n".join(json.dumps(entry) for entry in ENTRIES) + "\n")
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(["--today", "2026-12-09", "--days", "90"], self.disk.folder)

        self.assertEqual(code, 0)
        self.assertIn("- Posts: 5 (3 com métricas)", output.getvalue())

    def test_compares_before_and_since_a_day_with_the_since_option(self) -> None:
        self.disk.write("activity.jsonl", "\n".join(json.dumps(entry) for entry in BEFORE_AND_AFTER) + "\n")
        output = io.StringIO()

        with contextlib.redirect_stdout(output):
            code = main(["--today", "2026-12-09", "--since", "2026-11-30"], self.disk.folder)

        self.assertEqual(code, 0)
        self.assertIn("## Antes e depois de 30/11/2026", output.getvalue())

    def test_fails_on_a_broken_log(self) -> None:
        self.disk.write("activity.jsonl", "{not json\n")
        errors = io.StringIO()

        with contextlib.redirect_stderr(errors):
            code = main(["--today", "2026-12-09"], self.disk.folder)

        self.assertEqual(code, 2)
        self.assertIn("Could not read the activity log", errors.getvalue())


if __name__ == "__main__":
    unittest.main()
