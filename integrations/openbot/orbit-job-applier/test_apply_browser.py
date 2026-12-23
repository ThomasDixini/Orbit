"""Run with: python -m unittest discover -s integrations/openbot/orbit-job-applier"""

from __future__ import annotations

import contextlib
import doctest
import io
import tempfile
import unittest
from pathlib import Path
from typing import Any
from unittest import mock

import apply_browser
import page_controls
from apply_browser import SharedFiles
from page_controls import BrowserError


def load_tests(loader: unittest.TestLoader, tests: unittest.TestSuite, ignore: str | None) -> unittest.TestSuite:
    tests.addTests(doctest.DocTestSuite(apply_browser))
    return tests


def entry(ref: int, tag: str = "input", kind: str = "text", label: str = "Name", **extra: Any) -> dict[str, Any]:
    base = {"ref": ref, "tag": tag, "type": kind, "label": label, "value": "", "checked": False,
            "disabled": False, "required": False}
    return {**base, **extra}


class FakeLocator:
    """One numbered control: remembers what the script did to it."""

    def __init__(self, kind: str = "text", present: bool = True, covered: bool = False) -> None:
        self.covered = covered
        self.kind = kind
        self.present = present
        self.done: list[tuple[str, Any]] = []

    def count(self) -> int:
        return 1 if self.present else 0

    def evaluate(self, script: str) -> Any:
        if "click()" in script:
            self.done.append(("script-click", None))
            return self.kind == "radio"
        return self.kind

    def fill(self, text: str) -> None:
        self.done.append(("fill", text))

    def select_option(self, label: str) -> None:
        self.done.append(("select", label))

    def click(self, **options: Any) -> None:
        if self.covered:
            raise RuntimeError("element intercepts pointer events")
        self.done.append(("click", None))

    def set_input_files(self, path: str) -> None:
        self.done.append(("files", path))


class FakeFrame:
    def __init__(self, entries: list[dict[str, Any]], locator: FakeLocator | None = None) -> None:
        self.entries = entries
        self.control = locator or FakeLocator(present=False)
        self.started_at: list[int] = []

    def evaluate(self, script: str, start: int) -> list[dict[str, Any]]:
        self.started_at.append(start)
        return self.entries

    def locator(self, selector: str) -> FakeLocator:
        return self.control


class FakeChooser:
    def __init__(self, page: FakePage) -> None:
        self.page = page
        self.value = self

    def __enter__(self) -> FakeChooser:
        return self

    def __exit__(self, *error: object) -> None:
        return None

    def set_files(self, path: str) -> None:
        self.page.chosen.append(path)


class FakePage:
    def __init__(self, frames: list[FakeFrame] | None = None, text: str = "") -> None:
        self.frames = frames or [FakeFrame([])]
        self.url = "https://jobs.example/apply"
        self.text = text
        self.visited: list[str] = []
        self.chosen: list[str] = []
        self.pressed: list[str] = []
        self.waited: list[int] = []
        self.keyboard = self
        self.redirects: dict[str, str] = {}
        self.context = mock.Mock()

    def is_closed(self) -> bool:
        return False

    def title(self) -> str:
        return "Apply"

    def wait_for_load_state(self, state: str) -> None:
        return None

    def goto(self, address: str, wait_until: str) -> None:
        self.visited.append(address)
        self.url = self.redirects.get(address, "https://jobs.example/apply" if not self.redirects else address)

    def press(self, key: str) -> None:
        self.pressed.append(key)

    def wait_for_timeout(self, milliseconds: int) -> None:
        self.waited.append(milliseconds)

    def inner_text(self, selector: str) -> str:
        return self.text

    def expect_file_chooser(self) -> FakeChooser:
        return FakeChooser(self)


class RedirectingFrame(FakeFrame):
    """A frame that is destroyed by a redirect for the first reads."""

    def __init__(self, failures: int, message: str = "Execution context was destroyed") -> None:
        super().__init__([entry(1)])
        self.failures = failures
        self.message = message

    def evaluate(self, script: str, start: int) -> list[dict[str, Any]]:
        if self.failures > 0:
            self.failures -= 1
            raise RuntimeError(self.message)
        return super().evaluate(script, start)


class SnapshotTests(unittest.TestCase):
    def test_retries_while_the_page_is_redirecting(self) -> None:
        text = page_controls.snapshot(FakePage([RedirectingFrame(failures=2)]))

        self.assertEqual(text.splitlines()[1], '[1] input text "Name"')

    def test_gives_up_when_the_page_never_settles(self) -> None:
        page = FakePage([RedirectingFrame(failures=page_controls.SNAPSHOT_ATTEMPTS)])

        self.assertRaisesRegex(RuntimeError, "destroyed", page_controls.snapshot, page)

    def test_does_not_retry_another_error(self) -> None:
        frame = RedirectingFrame(failures=1, message="boom")

        self.assertRaisesRegex(RuntimeError, "boom", page_controls.snapshot, FakePage([frame]))

    def test_numbers_controls_on_across_frames(self) -> None:
        first = FakeFrame([entry(1), entry(2)])
        second = FakeFrame([entry(3, tag="button", kind="submit", label="Send")])

        text = page_controls.snapshot(FakePage([first, second]))

        self.assertEqual(
            (second.started_at, text.splitlines()[0], text.splitlines()[-1]),
            ([3], "https://jobs.example/apply | Apply", '[3] button submit "Send"'),
        )

    def test_says_when_there_is_nothing_to_use(self) -> None:
        self.assertIn("nothing to click or fill", page_controls.snapshot(FakePage()))


class ControlTests(unittest.TestCase):
    def test_finds_the_control_in_the_frame_that_holds_it(self) -> None:
        wanted = FakeLocator()
        page = FakePage([FakeFrame([]), FakeFrame([], wanted)])

        self.assertIs(page_controls.control(page, 4), wanted)

    def test_asks_for_a_new_snapshot_when_the_control_is_gone(self) -> None:
        self.assertRaisesRegex(BrowserError, "new snapshot", page_controls.control, FakePage(), 4)


class ActionTests(unittest.TestCase):
    def page_with(self, locator: FakeLocator) -> FakePage:
        return FakePage([FakeFrame([], locator)])

    def test_fill_types_the_text(self) -> None:
        field = FakeLocator()

        page_controls.do_fill(self.page_with(field), 1, "Ana Lima")

        self.assertEqual(field.done, [("fill", "Ana Lima")])

    def test_fill_never_types_into_a_password(self) -> None:
        field = FakeLocator(kind="password")

        page = self.page_with(field)

        self.assertRaisesRegex(BrowserError, "password", page_controls.do_fill, page, 1, "secret")

        self.assertEqual(field.done, [])

    def test_select_picks_by_visible_text(self) -> None:
        field = FakeLocator()

        page_controls.do_select(self.page_with(field), 2, "Brasil")

        self.assertEqual(field.done, [("select", "Brasil")])

    def test_click_clicks(self) -> None:
        button = FakeLocator(kind="submit")

        page_controls.do_click(self.page_with(button), 3)

        self.assertEqual(button.done, [("click", None)])

    def test_upload_sets_the_files_of_a_file_field(self) -> None:
        field = FakeLocator(kind="file")

        answer = page_controls.do_upload(self.page_with(field), 4, Path("out/cv.pdf"))

        self.assertEqual((field.done, answer), ([("files", str(Path("out/cv.pdf")))], "attached cv.pdf to [4]"))

    def test_upload_through_the_dialog_a_button_opens(self) -> None:
        button = FakeLocator(kind="button")
        page = self.page_with(button)

        page_controls.do_upload(page, 4, Path("out/cv.pdf"))

        self.assertEqual((button.done, page.chosen), ([("click", None)], [str(Path("out/cv.pdf"))]))

    def test_click_falls_back_to_a_script_click_when_something_covers_the_control(self) -> None:
        button = FakeLocator(kind="submit", covered=True)

        answer = page_controls.do_click(self.page_with(button), 3)

        self.assertEqual((button.done, "from the page" in answer), ([("script-click", None)], True))

    def test_click_says_how_a_radio_or_checkbox_ended(self) -> None:
        answers = [
            page_controls.do_click(self.page_with(FakeLocator(kind=kind)), 3) for kind in ("radio", "checkbox")
        ]

        self.assertEqual(answers, ["clicked [3]: it is now checked", "clicked [3]: it is now NOT checked"])

    def test_press_sends_the_key(self) -> None:
        page = FakePage()

        apply_browser.do_press(page, "Enter")

        self.assertEqual(page.pressed, ["Enter"])

    def test_wait_is_capped(self) -> None:
        page = FakePage()

        apply_browser.do_wait(page, 600)

        self.assertEqual(page.waited, [apply_browser.MAX_WAIT_SECONDS * 1000])

    def test_login_check_says_which_sites_are_signed_out(self) -> None:
        page = FakePage()
        page.redirects = {"https://www.linkedin.com/feed/": "https://www.linkedin.com/authwall?x=1"}

        lines = apply_browser.do_login_check(page).splitlines()

        self.assertEqual(
            (lines[0].startswith("linkedIn: SIGNED OUT"), lines[1].startswith("indeed: signed in"), len(lines)),
            (True, True, len(apply_browser.SIGN_IN_CHECKS)),
        )

    def test_login_check_sees_the_sign_in_link_of_a_site_that_keeps_its_address(self) -> None:
        page = FakePage(text="Vagas\nEntrar\nBuscar")

        lines = apply_browser.do_login_check(page).splitlines()

        self.assertIn("it shows the sign-in link", next(line for line in lines if line.startswith("gupy")))

    def test_login_check_reports_a_site_that_does_not_load(self) -> None:
        page = FakePage()
        page.goto = mock.Mock(side_effect=RuntimeError("net::ERR_TIMED_OUT"))  # type: ignore[method-assign]

        self.assertIn("linkedIn: unknown (net::ERR_TIMED_OUT)", apply_browser.do_login_check(page))

    def test_read_gives_a_long_page_in_parts(self) -> None:
        page = FakePage(text="x" * apply_browser.READ_LIMIT + "end")

        first, second = apply_browser.do_read(page), apply_browser.do_read(page, 2)

        self.assertEqual((first.splitlines()[-1], second), ("(part 1 of 2: `read 2` goes on)", "end"))
        self.assertRaisesRegex(BrowserError, "from 1 to 2", apply_browser.do_read, page, 3)

    def test_open_goes_to_the_page_and_lists_it(self) -> None:
        page = FakePage()

        text = apply_browser.do_open(page, "https://jobs.example/1")

        self.assertEqual((page.visited, text.splitlines()[0]), (["https://jobs.example/1"], "https://jobs.example/apply | Apply"))


class StartTests(unittest.TestCase):
    def test_does_not_open_a_second_window(self) -> None:
        launched: list[list[str]] = []

        answer = apply_browser.start(launch=launched.append, running=lambda: True)

        self.assertEqual((answer, launched), ("already open", []))

    def test_opens_the_window_with_the_profile_and_the_debug_port(self) -> None:
        launched: list[list[str]] = []
        states = iter([False, True])
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(
            apply_browser, "PROFILE_FOLDER", Path(folder) / "profile"
        ), mock.patch.object(apply_browser, "find_browser", return_value="edge.exe"), mock.patch.object(
            apply_browser.time, "sleep"
        ):
            answer = apply_browser.start(launch=launched.append, running=lambda: next(states))

        command = next(iter(launched), [""])
        self.assertEqual(
            (answer.startswith("opened"), command[0], f"--remote-debugging-port={apply_browser.DEBUG_PORT}" in command),
            (True, "edge.exe", True),
        )

    def test_gives_up_when_the_window_never_answers(self) -> None:
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(mock.patch.object(apply_browser, "PROFILE_FOLDER", Path(folder)))
        self.enterContext(mock.patch.object(apply_browser, "find_browser", return_value="edge.exe"))
        self.enterContext(mock.patch.object(apply_browser, "START_TIMEOUT_SECONDS", 0))

        self.assertRaisesRegex(
            BrowserError, "did not open", apply_browser.start, lambda command: None, lambda: False
        )

    def test_finds_the_browser_named_by_the_environment(self) -> None:
        with tempfile.NamedTemporaryFile(suffix=".exe") as exe, mock.patch.dict(
            apply_browser.os.environ, {apply_browser.BROWSER_VARIABLE: exe.name}
        ):
            self.assertEqual(apply_browser.find_browser(()), exe.name)

    def test_says_so_when_no_browser_is_installed(self) -> None:
        with mock.patch.dict(apply_browser.os.environ, {}, clear=True), self.assertRaisesRegex(BrowserError, "No Edge"):
            apply_browser.find_browser(("missing.exe",))


class OutputTests(unittest.TestCase):
    def test_writes_accents_to_a_console_that_cannot(self) -> None:
        raw = io.BytesIO()
        console = io.TextIOWrapper(raw, encoding="cp1252", errors="strict")

        apply_browser.use_utf8_output(console)
        console.write("Currículo ⚠")
        console.flush()

        self.assertEqual(raw.getvalue().decode("utf-8"), "Currículo ⚠")

    def test_leaves_a_stream_that_cannot_be_reconfigured(self) -> None:
        stream = object()

        apply_browser.use_utf8_output(stream)

        self.assertFalse(hasattr(stream, "reconfigure"))


class CommandLineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        (Path(self.folder.name) / "out").mkdir()
        (Path(self.folder.name) / "out" / "cv.pdf").write_bytes(b"%PDF-1.7")
        self.files = SharedFiles(Path(self.folder.name), Path(self.folder.name))

    def run_command(self, argv: list[str], page: FakePage) -> str:
        arguments = apply_browser.parse_arguments(argv)
        return apply_browser.run_on_page(arguments, page, self.files)

    def test_runs_click_on_the_numbered_control(self) -> None:
        button = FakeLocator()

        answer = self.run_command(["click", "7"], FakePage([FakeFrame([], button)]))

        self.assertEqual((answer, button.done), ("clicked [7]", [("click", None)]))

    def test_runs_upload_with_a_pdf_of_out(self) -> None:
        field = FakeLocator(kind="file")

        self.run_command(["upload", "2", "out/cv.pdf"], FakePage([FakeFrame([], field)]))

        self.assertEqual([kind for kind, _ in field.done], ["files"])

    def test_types_a_text_exactly_as_its_file_has_it(self) -> None:
        (Path(self.folder.name) / "posts").mkdir()
        (Path(self.folder.name) / "posts" / "p.txt").write_text("Olá.\n\nE vocês?\n", encoding="utf-8")
        editor = FakeLocator(kind="textbox")

        self.run_command(["fill-file", "7", "posts/p.txt"], FakePage([FakeFrame([], editor)]))

        self.assertIn(("fill", "Olá.\n\nE vocês?"), editor.done)

    def test_runs_press_wait_and_login_check(self) -> None:
        page = FakePage()

        answers = [self.run_command(["press", "Escape"], page), self.run_command(["wait", "2"], page)]

        self.assertEqual((answers, "linkedIn" in self.run_command(["login-check"], page)), (["pressed Escape", "waited 2s"], True))

    def test_refuses_press_and_wait_without_their_argument(self) -> None:
        for argv in (["press"], ["wait"], ["wait", "soon"], ["scroll", "down"], ["scroll", "2", "end"], ["read", "all"]):
            with self.subTest(argv=argv):
                self.assertRaises(BrowserError, self.run_command, argv, FakePage())

    def test_refuses_an_upload_of_another_file(self) -> None:
        self.assertRaises(BrowserError, self.run_command, ["upload", "2", "../cv.pdf"], FakePage())

    def test_asks_for_the_number_and_the_value(self) -> None:
        for argv in (["click"], ["click", "abc"], ["fill", "3"]):
            with self.subTest(argv=argv):
                self.assertRaises(BrowserError, self.run_command, argv, FakePage())

    def test_runs_fill_select_open_snapshot_and_read(self) -> None:
        field = FakeLocator()
        page = FakePage([FakeFrame([], field)], text="Hello")

        answers = [
            self.run_command(["fill", "1", "Ana"], page),
            self.run_command(["select", "1", "Brasil"], page),
            self.run_command(["read"], page),
            self.run_command(["open", "https://jobs.example/1"], page).splitlines()[0],
            self.run_command(["snapshot"], page).splitlines()[0],
        ]

        self.assertEqual(
            answers,
            ["filled [1]", "selected Brasil in [1]", "Hello",
             "https://jobs.example/apply | Apply", "https://jobs.example/apply | Apply"],
        )

    def test_main_prints_the_error_and_exits_with_2(self) -> None:
        output = io.StringIO()

        with contextlib.redirect_stdout(output), mock.patch.object(apply_browser, "is_running", return_value=False):
            code = apply_browser.main(["snapshot"], self.files)

        self.assertEqual((code, "run `start` first" in output.getvalue()), (2, True))

    def test_says_so_when_playwright_is_not_installed(self) -> None:
        self.enterContext(mock.patch.object(apply_browser, "is_running", return_value=True))
        self.enterContext(mock.patch.dict("sys.modules", {"playwright": None, "playwright.sync_api": None}))

        self.assertRaisesRegex(BrowserError, "pip install playwright", apply_browser.agent_tabs().__enter__)

    def test_main_start_prints_the_answer(self) -> None:
        output = io.StringIO()

        with contextlib.redirect_stdout(output), mock.patch.object(apply_browser, "start", return_value="already open"):
            code = apply_browser.main(["start"], self.files)

        self.assertEqual((code, output.getvalue().strip()), (0, "already open"))

    def run_main(self, tabs: Any, *argv: str) -> tuple[int, str]:
        output = io.StringIO()
        with contextlib.redirect_stdout(output), mock.patch.object(
            apply_browser, "agent_tabs", lambda: contextlib.nullcontext(tabs)
        ):
            return apply_browser.main(list(argv), self.files), output.getvalue().strip()

    def test_main_runs_a_command_on_the_agents_tab(self) -> None:
        tabs = mock.Mock(**{"current.return_value": FakePage(text="Hello")})

        self.assertEqual(self.run_main(tabs, "read"), (0, "Hello"))

    def test_main_closes_a_tab(self) -> None:
        tabs = mock.Mock(**{"close_current.return_value": "closed the tab"})

        self.assertEqual(self.run_main(tabs, "close-tab"), (0, "closed the tab"))

    def test_stop_closes_the_browser_only_when_no_other_agent_uses_it(self) -> None:
        for in_use, closed in ((True, 0), (False, 1)):
            with self.subTest(in_use=in_use):
                tabs = mock.Mock(**{"close_all.return_value": in_use})

                self.run_main(tabs, "stop")

                self.assertEqual(tabs.close_browser.call_count, closed)


if __name__ == "__main__":
    unittest.main()
