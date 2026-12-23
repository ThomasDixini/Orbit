"""Run with: python -m unittest discover -s integrations/openbot/orbit-linkedin-presence"""

from __future__ import annotations

import contextlib
import doctest
import io
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import activity
from activity import LOG, LinkedInFolder, main

BRASILIA = timezone(timedelta(hours=-3))
NOW = datetime(2026, 12, 9, 10, 30, tzinfo=BRASILIA)
POST_LINK = "https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/"
SHARED_LINK = "https://www.linkedin.com/posts/ana_dotnet-activity-7401234567890123456-AbCd?utm_source=share"
OTHER_LINK = "https://www.linkedin.com/feed/update/urn:li:activity:7409999999999999999/"
COMMENT_LINK = (
    "https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/"
    "?commentUrn=urn%3Ali%3Acomment%3A%28activity%3A7401234567890123456%2C7402000000000000000%29"
)
DASH_COMMENT_LINK = (
    "https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456/"
    "?dashCommentUrn=urn%3Ali%3Afsd_comment%3A%287402000000000000000%2Curn%3Ali%3Aactivity%3A7401234567890123456%29"
)
THREAD_ANSWER_LINK = (
    f"{DASH_COMMENT_LINK}"
    "&dashReplyUrn=urn%3Ali%3Afsd_comment%3A%287404000000000000000%2Curn%3Ali%3Aactivity%3A7401234567890123456%29"
)
FIRST_COMMENT = "Passei por isso ao migrar para o .NET 8: o ganho veio do pooling de conexões."
SECOND_COMMENT = "Boa pergunta sobre filas. No meu caso o RabbitMQ com retries exponenciais resolveu."
CONVERSATION_LINK = "https://www.linkedin.com/messaging/thread/2-YjQ1NmE0ZDMtNGM1Yi00/"
PROFILE_LINK = "https://www.linkedin.com/in/rui-souza/"
POST_TEXT = "Três coisas que aprendi com Minimal APIs.\n\nA primeira é que menos código não é menos design."


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(activity))
    return tests


class LinkedInFolderOnDisk:
    """A temporary LinkedIn folder where the scripts run, with texts and preferences written on demand."""

    def __init__(self) -> None:
        self._folder = tempfile.TemporaryDirectory()
        self.root = Path(self._folder.name)
        self.folder = LinkedInFolder(self.root)
        self._texts = 0

    def write(self, name: str, content: str) -> str:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return name

    def text(self, content: str) -> str:
        self._texts += 1
        return self.write(f"drafts/text-{self._texts}.txt", content)

    def limits(self, **limits: int) -> None:
        self.write("preferences.json", json.dumps({"dailyLimits": limits}))

    def run(self, *argv: str, now: datetime = NOW) -> tuple[int, dict[str, Any]]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(list(argv), self.folder, now)
        return code, json.loads(output.getvalue())

    def comment(
        self, link: str, content: str, now: datetime = NOW, command: str = "record"
    ) -> tuple[int, dict[str, Any]]:
        return self.run(command, "--kind", "comment", "--target", link, "--text-file", self.text(content), now=now)

    def post(self, post_id: str, content: str, *extra: str, now: datetime = NOW) -> tuple[int, dict[str, Any]]:
        name = self.write(f"posts/{post_id}.txt", content)
        return self.run("record", "--kind", "post", "--target", post_id, "--text-file", name, *extra, now=now)

    def metrics(self, post_id: str, impressions: int, now: datetime = NOW) -> tuple[int, dict[str, Any]]:
        return self.run(
            "record", "--kind", "metrics", "--target", post_id, "--impressions", str(impressions),
            "--reactions", "10", "--comments", "2", "--reposts", "1", now=now,
        )

    def log(self) -> list[dict[str, Any]]:
        path = self.root / LOG
        if not path.exists():
            return []
        return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]

    def close(self) -> None:
        self._folder.cleanup()


class FolderTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.disk = LinkedInFolderOnDisk()
        self.addCleanup(self.disk.close)


class CommentTests(FolderTestCase):
    def test_records_a_comment_without_echoing_its_text(self) -> None:
        code, result = self.disk.comment(POST_LINK, FIRST_COMMENT)

        self.assertEqual(code, 0)
        self.assertEqual(result["recorded"]["day"], "2026-12-09")
        self.assertNotIn("text", result["recorded"])
        self.assertEqual(self.disk.log()[0]["text"], FIRST_COMMENT)

    def test_refuses_a_second_comment_on_the_same_post_with_another_link(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        code, result = self.disk.comment(SHARED_LINK, SECOND_COMMENT)

        self.assertEqual(code, 2)
        self.assertIn("Already commented on", result["error"])
        self.assertEqual(len(self.disk.log()), 1)

    def test_refuses_a_comment_that_repeats_one_left_on_another_post(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        code, result = self.disk.comment(OTHER_LINK, FIRST_COMMENT.replace("isso", "isto"))

        self.assertEqual(code, 2)
        self.assertIn("Expected a text written for this comment", result["error"])

    def test_accepts_the_same_words_again_after_90_days(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT, now=NOW - timedelta(days=91))

        code, _ = self.disk.comment(OTHER_LINK, FIRST_COMMENT)

        self.assertEqual(code, 0)

    def test_refuses_a_comment_over_the_daily_limit(self) -> None:
        self.disk.limits(comments=1)
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        code, result = self.disk.comment(OTHER_LINK, SECOND_COMMENT)

        self.assertEqual(code, 2)
        self.assertEqual(result["error"], "Daily limit reached: 1 of 1 comments on 2026-12-09")

    def test_counts_the_limit_per_day(self) -> None:
        self.disk.limits(comments=1)
        self.disk.comment(POST_LINK, FIRST_COMMENT, now=NOW - timedelta(days=1))

        code, _ = self.disk.comment(OTHER_LINK, SECOND_COMMENT)

        self.assertEqual(code, 0)

    def test_refuses_a_comment_longer_than_linkedin_takes(self) -> None:
        code, result = self.disk.comment(POST_LINK, "a" * 1251)

        self.assertEqual(code, 2)
        self.assertIn("Expected a comment of 1-1250 characters, received 1251", result["error"])

    def test_refuses_a_link_that_is_not_linkedin(self) -> None:
        code, result = self.disk.comment("https://example.com/post/1", FIRST_COMMENT)

        self.assertEqual(code, 2)
        self.assertIn("Expected --target to be a LinkedIn link", result["error"])

    def test_refuses_a_text_file_out_of_the_folder(self) -> None:
        code, result = self.disk.run("record", "--kind", "comment", "--target", POST_LINK, "--text-file", "../x.txt")

        self.assertEqual(code, 2)
        self.assertIn("Expected a path inside", result["error"])


class CheckTests(FolderTestCase):
    def test_tells_how_many_are_left_without_recording(self) -> None:
        self.disk.limits(comments=3)
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        code, result = self.disk.comment(OTHER_LINK, SECOND_COMMENT, command="check")

        self.assertEqual((code, result), (0, {"allowed": True, "left": 2}))
        self.assertEqual(len(self.disk.log()), 1)

    def test_answers_why_an_action_is_not_allowed(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        code, result = self.disk.comment(SHARED_LINK, SECOND_COMMENT, command="check")

        self.assertEqual(code, 0)
        self.assertFalse(result["allowed"])
        self.assertIn("Already commented on", result["reason"])

    def test_answers_for_the_target_and_the_limit_before_the_text_is_written(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT)

        _, open_post = self.disk.run("check", "--kind", "comment", "--target", OTHER_LINK)
        _, done_post = self.disk.run("check", "--kind", "comment", "--target", SHARED_LINK)

        self.assertEqual(open_post, {"allowed": True, "left": 4})
        self.assertFalse(done_post["allowed"])

    def test_requires_the_text_to_record(self) -> None:
        code, result = self.disk.run("record", "--kind", "comment", "--target", POST_LINK)

        self.assertEqual(code, 2)
        self.assertEqual(result["error"], "Expected --text-file with the comment's exact text")

    def test_requires_the_kind_of_action(self) -> None:
        code, result = self.disk.run("check", "--target", POST_LINK)

        self.assertEqual(code, 2)
        self.assertIn("Expected --kind", result["error"])


class ReplyAndReactionTests(FolderTestCase):
    def test_refuses_a_second_reply_to_the_same_comment(self) -> None:
        reply = ("record", "--kind", "reply", "--target", COMMENT_LINK, "--text-file")
        self.disk.run(*reply, self.disk.text("Obrigado, Ana! Foi exatamente isso."))

        code, result = self.disk.run(*reply, self.disk.text("Vale também olhar o pooling."))

        self.assertEqual(code, 2)
        self.assertIn("Already replied to", result["error"])

    def test_replies_to_another_comment_of_the_same_post(self) -> None:
        self.disk.run("record", "--kind", "reply", "--target", DASH_COMMENT_LINK, "--text-file", self.disk.text("Valeu!"))

        for link in (DASH_COMMENT_LINK.replace("7402000000000000000", "7403000000000000000"), THREAD_ANSWER_LINK):
            with self.subTest(link=link):
                _, result = self.disk.run("check", "--kind", "reply", "--target", link)

                self.assertTrue(result["allowed"])

    def test_knows_a_comment_by_both_shapes_of_its_link(self) -> None:
        self.disk.run("record", "--kind", "reply", "--target", COMMENT_LINK, "--text-file", self.disk.text("Valeu!"))

        _, result = self.disk.run("check", "--kind", "reply", "--target", DASH_COMMENT_LINK)

        self.assertFalse(result["allowed"])

    def test_a_reply_to_a_comment_is_not_a_reply_to_the_post(self) -> None:
        self.disk.run("record", "--kind", "reply", "--target", COMMENT_LINK, "--text-file", self.disk.text("Valeu!"))

        code, _ = self.disk.run("record", "--kind", "reply", "--target", POST_LINK, "--text-file", self.disk.text("Oi"))

        self.assertEqual(code, 0)

    def test_records_a_reaction_once_per_post(self) -> None:
        code, result = self.disk.run("record", "--kind", "reaction", "--target", POST_LINK, "--reaction", "insightful")
        again, refused = self.disk.run("record", "--kind", "reaction", "--target", SHARED_LINK)

        self.assertEqual((code, result["recorded"]["reaction"]), (0, "insightful"))
        self.assertEqual(again, 2)
        self.assertIn("Already reacted to", refused["error"])

    def test_refuses_an_unknown_reaction(self) -> None:
        code, result = self.disk.run("record", "--kind", "reaction", "--target", POST_LINK, "--reaction", "wow")

        self.assertEqual(code, 2)
        self.assertIn("Expected --reaction to be one of", result["error"])


class PostTests(FolderTestCase):
    def test_counts_a_scheduled_post_on_the_day_it_goes_out(self) -> None:
        code, result = self.disk.post("2026-12-10-minimal-apis", POST_TEXT, "--scheduled-for", "2026-12-10T08:30")

        self.assertEqual(code, 0)
        self.assertEqual(result["recorded"]["day"], "2026-12-10")
        _, today = self.disk.run("today")
        self.assertEqual(today["done"]["post"], 0)

    def test_refuses_a_second_post_on_the_same_day(self) -> None:
        self.disk.post("2026-12-09-minimal-apis", POST_TEXT)

        code, result = self.disk.post("2026-12-09-filas", "Filas não são só para escalar.")

        self.assertEqual(code, 2)
        self.assertEqual(result["error"], "Daily limit reached: 1 of 1 posts on 2026-12-09")

    def test_refuses_a_post_that_repeats_an_earlier_one(self) -> None:
        self.disk.post("2026-11-10-minimal-apis", POST_TEXT, now=NOW - timedelta(days=29))

        code, result = self.disk.post("2026-12-09-minimal-apis-2", POST_TEXT + " Ou quase.")

        self.assertEqual(code, 2)
        self.assertIn("Expected a text written for this post", result["error"])

    def test_refuses_a_post_id_that_is_not_a_file_name(self) -> None:
        code, result = self.disk.post("Minimal APIs", POST_TEXT)

        self.assertEqual(code, 2)
        self.assertIn("Expected --target to be a post id", result["error"])

    def test_refuses_a_schedule_in_another_shape(self) -> None:
        code, result = self.disk.post("2026-12-10-x", POST_TEXT, "--scheduled-for", "10/12/2026 08:30")

        self.assertEqual(code, 2)
        self.assertIn("Expected --scheduled-for as yyyy-MM-ddTHH:mm", result["error"])

    def test_refuses_an_unknown_format(self) -> None:
        code, result = self.disk.post("2026-12-09-x", POST_TEXT, "--format", "carousel")

        self.assertEqual(code, 2)
        self.assertIn("Expected --format to be one of", result["error"])


class TopicSourceTests(FolderTestCase):
    def test_records_where_a_post_topic_came_from(self) -> None:
        code, result = self.disk.post("2026-12-09-filas", POST_TEXT, "--topic-source", "trend")

        self.assertEqual((code, result["recorded"]["topicSource"]), (0, "trend"))

    def test_records_a_post_about_the_news_of_the_day(self) -> None:
        code, result = self.disk.post("2026-12-09-cve-php", POST_TEXT, "--topic-source", "news")

        self.assertEqual((code, result["recorded"]["topicSource"]), (0, "news"))

    def test_refuses_an_unknown_topic_source(self) -> None:
        code, result = self.disk.post("2026-12-09-filas", POST_TEXT, "--topic-source", "rumor")

        self.assertEqual(code, 2)
        self.assertIn("Expected --topic-source to be one of", result["error"])


class MessageTests(FolderTestCase):
    def send(self, content: str, now: datetime = NOW) -> tuple[int, dict[str, Any]]:
        text_file = self.disk.text(content)
        return self.disk.run(
            "record", "--kind", "message", "--target", CONVERSATION_LINK, "--text-file", text_file, now=now
        )

    def test_records_several_messages_in_the_same_conversation(self) -> None:
        self.send("Oi Rui, obrigado pela mensagem!")

        code, _ = self.send("Sim, uso RabbitMQ com retries no dia a dia.", now=NOW + timedelta(minutes=30))

        self.assertEqual(code, 0)

    def test_refuses_a_message_over_the_daily_limit(self) -> None:
        self.disk.limits(messages=1)
        self.send("Oi Rui, obrigado pela mensagem!")

        code, result = self.send("Sim, uso RabbitMQ com retries no dia a dia.")

        self.assertEqual(code, 2)
        self.assertIn("1 of 1 messages", result["error"])

    def test_requires_the_text_of_a_message(self) -> None:
        code, result = self.disk.run("record", "--kind", "message", "--target", CONVERSATION_LINK)

        self.assertEqual(code, 2)
        self.assertIn("--text-file", result["error"])


class InvitationTests(FolderTestCase):
    def test_accepts_an_invitation_once_per_person(self) -> None:
        self.disk.run("record", "--kind", "invitation", "--target", PROFILE_LINK)

        code, result = self.disk.run("record", "--kind", "invitation", "--target", PROFILE_LINK)

        self.assertEqual(code, 2)
        self.assertIn("Already accepted the invitation of", result["error"])

    def test_refuses_an_invitation_that_is_not_a_linkedin_link(self) -> None:
        code, result = self.disk.run("record", "--kind", "invitation", "--target", "https://example.com/in/ana")

        self.assertEqual(code, 2)
        self.assertIn("LinkedIn link", result["error"])


class TrendTests(FolderTestCase):
    def record(self, *extra: str) -> tuple[int, dict[str, Any]]:
        return self.disk.run(
            "record", "--kind", "trend", "--target", POST_LINK, "--topic", "Minimal APIs",
            "--angle", "um erro e a lição", *extra,
        )

    def test_records_a_trending_post_with_its_numbers(self) -> None:
        code, result = self.record("--reactions", "840", "--comments", "96")

        self.assertEqual(code, 0)
        self.assertEqual(
            (result["recorded"]["topic"], result["recorded"]["reactions"], result["recorded"]["comments"]),
            ("Minimal APIs", 840, 96),
        )

    def test_never_limits_how_many_trends_are_recorded(self) -> None:
        self.disk.limits(reactions=0)

        self.assertEqual(self.record("--reactions", "1", "--comments", "1")[0], 0)
        self.assertEqual(self.record("--reactions", "2", "--comments", "1")[0], 0)

    def test_refuses_a_trend_without_its_numbers(self) -> None:
        code, result = self.record()

        self.assertEqual(code, 2)
        self.assertIn("Expected --reactions", result["error"])

    def test_refuses_a_trend_without_a_topic(self) -> None:
        code, result = self.disk.run(
            "record", "--kind", "trend", "--target", POST_LINK, "--angle", "x", "--reactions", "1", "--comments", "1"
        )

        self.assertEqual(code, 2)
        self.assertIn("Expected --topic of 1-200 characters", result["error"])


class ReadingTests(FolderTestCase):
    def test_records_every_reading_of_a_post(self) -> None:
        self.disk.metrics("2026-12-01-filas", 300)

        code, _ = self.disk.metrics("2026-12-01-filas", 450)

        self.assertEqual(code, 0)
        self.assertEqual([entry["impressions"] for entry in self.disk.log()], [300, 450])

    def test_refuses_a_reading_without_a_number(self) -> None:
        code, result = self.disk.run("record", "--kind", "metrics", "--target", "2026-12-01-filas")

        self.assertEqual(code, 2)
        self.assertIn("Expected --impressions as a whole number of at least 0, received None", result["error"])

    def test_records_a_reading_of_the_profile(self) -> None:
        code, result = self.disk.run(
            "record", "--kind", "profile", "--profile-views", "85", "--search-appearances", "40"
        )

        self.assertEqual(code, 0)
        self.assertEqual((result["recorded"]["profileViews"], result["recorded"]["searchAppearances"]), (85, 40))


class TodayTests(FolderTestCase):
    def test_sums_up_the_day_with_the_default_limits(self) -> None:
        self.disk.comment(POST_LINK, FIRST_COMMENT)
        self.disk.run("record", "--kind", "reaction", "--target", OTHER_LINK)

        code, result = self.disk.run("today")

        self.assertEqual(code, 0)
        self.assertEqual(
            result["done"], {"post": 0, "comment": 1, "reply": 0, "reaction": 1, "message": 0, "invitation": 0}
        )
        self.assertEqual(
            result["left"], {"post": 1, "comment": 4, "reply": 20, "reaction": 19, "message": 20, "invitation": 30}
        )

    def test_counts_the_posts_of_the_week_from_monday(self) -> None:
        self.disk.post("2026-12-06-sunday", "Post de domingo.", now=NOW - timedelta(days=3))
        self.disk.post("2026-12-08-tuesday", "Post de terça.", now=NOW - timedelta(days=1))

        _, result = self.disk.run("today")

        self.assertEqual(result["postsThisWeek"], 1)

    def test_lists_the_posts_whose_numbers_are_due(self) -> None:
        self.disk.post("2026-12-09-too-new", "Novo demais.", now=NOW)
        self.disk.post("2026-12-01-never-read", "Nunca lido.", now=NOW - timedelta(days=8))
        self.disk.post("2026-11-30-read-lately", "Lido há pouco.", now=NOW - timedelta(days=9))
        self.disk.post("2026-11-20-read-long-ago", "Lido há tempo.", now=NOW - timedelta(days=19))
        self.disk.post("2026-10-01-too-old", "Antigo demais.", now=NOW - timedelta(days=69))
        self.disk.metrics("2026-11-30-read-lately", 100, now=NOW - timedelta(days=3))
        self.disk.metrics("2026-11-20-read-long-ago", 100, now=NOW - timedelta(days=12))

        _, result = self.disk.run("today")

        self.assertEqual(result["metricsDue"], ["2026-12-01-never-read", "2026-11-20-read-long-ago"])

    def test_reads_a_new_post_every_day_of_its_first_week(self) -> None:
        self.disk.post("2026-12-08-new", "Novo.", now=NOW - timedelta(days=1))
        self.disk.post("2026-12-07-read-today", "Lido hoje.", now=NOW - timedelta(days=2))
        self.disk.metrics("2026-12-07-read-today", 100)

        _, result = self.disk.run("today")

        self.assertEqual(result["metricsDue"], ["2026-12-08-new"])

    def test_tells_the_last_reading_of_the_profile(self) -> None:
        reading = ("record", "--kind", "profile", "--profile-views", "1", "--search-appearances", "1")
        self.disk.run(*reading, now=NOW - timedelta(days=9))
        self.disk.run(*reading, now=NOW - timedelta(days=2))

        _, result = self.disk.run("today")

        self.assertEqual(result["lastProfileReading"], "2026-12-07")


if __name__ == "__main__":
    unittest.main()
