"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier"""

from __future__ import annotations

import contextlib
import doctest
import json
import tempfile
import unittest
from collections.abc import Iterator
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest import mock

import browser_tabs
from browser_tabs import AgentTabs
from page_controls import BrowserError


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(browser_tabs))
    return tests


class FakeTab:
    def __init__(self, browser: FakeBrowser, tab: str, opener: str = "") -> None:
        self.browser = browser
        self.tab = tab
        self.opener = opener
        self.url = f"https://jobs.example/{tab}"

    def close(self) -> None:
        self.browser.pages.remove(self)


class FakeBrowser:
    """A browser whose context is itself, with its tabs in the order the test gives."""

    def __init__(self) -> None:
        self.pages: list[FakeTab] = []
        self.contexts = [self]
        self.sent: list[str] = []

    def open(self, tab: str, opener: str = "") -> FakeTab:
        page = FakeTab(self, tab, opener)
        self.pages.append(page)
        return page

    def new_cdp_session(self, page: FakeTab) -> Any:
        info = {"targetId": page.tab, **({"openerId": page.opener} if page.opener else {})}
        return SimpleNamespace(send=lambda command: {"targetInfo": info}, detach=lambda: None)

    def new_browser_cdp_session(self) -> Any:
        return SimpleNamespace(send=self._send)

    def _send(self, command: str, options: dict[str, Any] | None = None) -> None:
        self.sent.append(command)
        if command == "Target.createTarget":
            self.open(f"window-{len(self.pages)}")

    @contextlib.contextmanager
    def expect_page(self) -> Iterator[Any]:
        opened = SimpleNamespace(value=None)
        yield opened
        opened.value = self.pages[-1]


class AgentTabsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory())) / "tabs"
        self.browser = FakeBrowser()

    def tabs(self, owner: str = "scout") -> AgentTabs:
        return AgentTabs(self.browser, self.folder, owner)

    def test_opens_a_window_of_its_own_and_keeps_using_it(self) -> None:
        self.browser.open("user")

        first = self.tabs().current()
        again = self.tabs().current()

        self.assertIs(first, again)
        self.assertEqual((first.tab, len(self.browser.pages)), ("window-1", 2))

    def test_two_agents_never_share_a_tab(self) -> None:
        self.assertIsNot(self.tabs("scout").current(), self.tabs("social").current())

    def test_follows_a_link_that_opened_another_tab_whatever_the_order_of_the_list(self) -> None:
        own = self.tabs().current()
        company = self.browser.open("company", opener=own.tab)
        self.browser.pages.reverse()

        self.assertIs(self.tabs().current(), company)

    def test_follows_a_tab_opened_by_a_tab_that_closed_in_between(self) -> None:
        own = self.tabs().current()
        redirect = self.browser.open("redirect", opener=own.tab)
        self.tabs().current()
        form = self.browser.open("form", opener="redirect")
        redirect.close()

        self.assertIs(self.tabs().current(), form)

    def test_ignores_a_tab_another_agent_opened(self) -> None:
        own = self.tabs("scout").current()
        other = self.tabs("social").current()
        self.browser.open("their-link", opener=other.tab)

        self.assertIs(self.tabs("scout").current(), own)

    def test_close_current_goes_back_to_the_tab_before(self) -> None:
        own = self.tabs().current()
        self.browser.open("company", opener=own.tab)

        answer = self.tabs().close_current()

        self.assertIn(own.url, answer)
        self.assertIs(self.tabs().current(), own)

    def test_close_current_keeps_the_only_tab(self) -> None:
        self.tabs().current()

        self.assertRaisesRegex(BrowserError, "no other tab", self.tabs().close_current)

    def test_close_all_leaves_the_tabs_of_another_agent(self) -> None:
        self.tabs("scout").current()
        other = self.tabs("social").current()

        in_use = self.tabs("scout").close_all()

        self.assertEqual((in_use, self.browser.pages), (True, [other]))

    def test_close_all_says_when_nobody_else_is_working(self) -> None:
        self.tabs().current()
        (self.folder / "social.json").write_text('["closed-long-ago"]', encoding="utf-8")

        self.assertFalse(self.tabs().close_all())

    def test_close_browser_asks_the_browser_to_close(self) -> None:
        self.tabs().close_browser()

        self.assertEqual(self.browser.sent, ["Browser.close"])

    def test_opens_a_new_window_when_the_record_is_unreadable(self) -> None:
        self.folder.mkdir()
        (self.folder / "scout.json").write_text("{not json", encoding="utf-8")

        self.tabs().current()

        self.assertEqual(json.loads((self.folder / "scout.json").read_text(encoding="utf-8")), ["window-0"])


class OwnerTests(unittest.TestCase):
    def test_the_environment_names_the_owner_without_reaching_other_folders(self) -> None:
        with mock.patch.dict(browser_tabs.os.environ, {browser_tabs.OWNER_VARIABLE: "../../me"}):
            self.assertEqual(browser_tabs.owner_name(Path("apply_browser.py")), "me")


class NewTabTests(unittest.TestCase):
    def page(self, closed: bool = False) -> Any:
        page = mock.Mock()
        page.is_closed.return_value = closed
        return page

    def test_says_when_a_click_opened_a_tab(self) -> None:
        page = self.page()
        page.wait_for_timeout.side_effect = lambda _: page.context.on.call_args.args[1]("new tab")

        self.assertIn("a new tab opened", browser_tabs.noting_new_tabs(page, lambda: "clicked [3]"))

    def test_answers_as_it_is_when_no_tab_opened(self) -> None:
        self.assertEqual(browser_tabs.noting_new_tabs(self.page(), lambda: "clicked [3]"), "clicked [3]")

    def test_does_not_wait_on_a_tab_the_click_closed(self) -> None:
        page = self.page(closed=True)

        browser_tabs.noting_new_tabs(page, lambda: "clicked [3]")

        page.wait_for_timeout.assert_not_called()


if __name__ == "__main__":
    unittest.main()
