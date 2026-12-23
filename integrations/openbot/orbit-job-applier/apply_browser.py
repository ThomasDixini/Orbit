"""A browser the applier can attach files with: the agent's own browser cannot fill a file field.

The OpenBot browser clicks and types but has no command to choose a file, so a resume PDF could never be
uploaded. This script drives a real Edge (or Chrome) window instead, through Playwright, with a profile folder
of its own. The user signs in to LinkedIn, Indeed, Gupy... in that window once; the sessions stay in the profile.

Usage, one command at a time, each printing plain text:
    python apply_browser.py start                      # opens the window (signed-in profile) if it is not open
    python apply_browser.py open https://...           # goes to a page, then lists what can be used on it
    python apply_browser.py snapshot                   # lists the fields and buttons, each with a number
    python apply_browser.py fill 7 "Ana Lima"          # types into field 7
    python apply_browser.py fill-file 7 posts/2026-12-10-x.txt   # types a LinkedIn text exactly as its file has it
    python apply_browser.py select 9 "Brasil"          # picks an option of the list 9
    python apply_browser.py pick 9 "Brasil"            # types in a searchable list and clicks the option it offers
    python apply_browser.py pick 9 "Lima" "Lima, Peru" # the same, when several options match what was typed
    python apply_browser.py pick 9 ""                  # says which options a list has
    python apply_browser.py click 12                   # clicks button, link, checkbox or radio 12
    python apply_browser.py upload 4 "out/Ana Lima - Acme - li-1.pdf"   # attaches the PDF to file field 4
    python apply_browser.py read                       # the text of the page, to read messages and questions
    python apply_browser.py read 2                     # the next part of a long text
    python apply_browser.py scroll 3                   # rolls 3 screens down, to load more comments or jobs
    python apply_browser.py scroll 3 12                # the same in the side list that holds control 12
    python apply_browser.py press Enter                # presses a key (Enter in a search box, Escape on a popup...)
    python apply_browser.py wait 3                     # waits up to 30 seconds for the page to settle
    python apply_browser.py login-check                # which job sites are signed in and which are not
    python apply_browser.py close-tab                  # closes the tab a link opened and goes back to the one before
    python apply_browser.py stop                       # closes your tabs, and the browser when no agent uses it

Each agent has a window of its own in the same signed-in browser, so two agents can work at the same time. A link
that opens a new tab moves the next commands there.

The numbers belong to the latest snapshot: after a page changes, take a new one. `upload` also works on a
button that opens the file dialog ("Upload resume"). Only a PDF inside `out/` of the resume folder
(`~/OpenBot/Shared/resume`, or ORBIT_RESUME_DIR) or an image or PDF inside `media/` of the LinkedIn folder
(`~/OpenBot/Shared/linkedin`, or ORBIT_LINKEDIN_DIR) can be attached, and password fields are never touched: the
user types those. Needs `pip install playwright`; no browser download, it uses the one already installed.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
import urllib.request
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from browser_tabs import AgentTabs, noting_new_tabs, owner_name
from page_controls import BrowserError, do_click, do_fill, do_pick, do_scroll, do_select, do_upload, snapshot

DEBUG_PORT = 9333
START_TIMEOUT_SECONDS = 20
READ_LIMIT = 6000
MAX_WAIT_SECONDS = 30
SETTLE_MILLISECONDS = 2000
RESUME_FOLDER_VARIABLE = "ORBIT_RESUME_DIR"
LINKEDIN_FOLDER_VARIABLE = "ORBIT_LINKEDIN_DIR"
BROWSER_VARIABLE = "ORBIT_BROWSER_EXE"
MEDIA_TYPES = (".png", ".jpg", ".jpeg", ".pdf")
TEXT_FOLDERS = ("posts", "drafts")
DEFAULT_RESUME_FOLDER = Path.home() / "OpenBot" / "Shared" / "resume"
DEFAULT_LINKEDIN_FOLDER = Path.home() / "OpenBot" / "Shared" / "linkedin"
PROFILE_FOLDER = Path.home() / "OpenBot" / "Shared" / "browser-profile"
TABS_FOLDER = PROFILE_FOLDER.parent / "browser-tabs"
# Each agent works in a window of its own, so a window behind another one must not be put to sleep.
WINDOW_FLAGS = (
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
)
BROWSER_PATHS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
)

# A page only a signed-in user can see, and the pieces of an address a site sends visitors to when it wants them
# to sign in. Landing on one of those after the redirects means the profile is signed out.
SIGN_IN_CHECKS = {
    "linkedIn": ("https://www.linkedin.com/feed/", ("/login", "/authwall", "/checkpoint", "/uas/")),
    "indeed": ("https://myjobs.indeed.com/", ("secure.indeed.com", "/account/login", "/auth")),
    "glassdoor": ("https://www.glassdoor.com.br/member/profile/", ("/login", "/profile/login")),
    "gupy": ("https://portal.gupy.io/", ("/login", "/signin")),
}
# Sites that stay on the same address when signed out and show a sign-in link instead: that link's text.
SIGN_IN_LINK_TEXT = {"gupy": "Entrar"}


class SharedFiles:
    """The files the browser may use: resumes in `out/`, post images in `media/`, LinkedIn texts in `posts/` and `drafts/`.

    The path comes from an agent, so it must not reach any other file on the PC.
    """

    def __init__(self, resume: Path, linkedin: Path) -> None:
        self._resume = resume.expanduser().resolve()
        self._linkedin = linkedin.expanduser().resolve()

    @classmethod
    def from_environment(cls) -> SharedFiles:
        """The folders ORBIT_RESUME_DIR and ORBIT_LINKEDIN_DIR name, or the shared OpenBot ones."""
        return cls(
            Path(os.environ.get(RESUME_FOLDER_VARIABLE) or DEFAULT_RESUME_FOLDER),
            Path(os.environ.get(LINKEDIN_FOLDER_VARIABLE) or DEFAULT_LINKEDIN_FOLDER),
        )

    def attachment(self, argument: str) -> Path:
        """The resume PDF or post image an argument names, which must exist inside its folder.

        >>> SharedFiles(Path("resume"), Path("linkedin")).attachment("../secrets.txt")  # doctest: +ELLIPSIS
        Traceback (most recent call last):
        page_controls.BrowserError: Expected a file in out/ (.pdf) or media/ (...), received "../secrets.txt"
        """
        resume, media = (self._resume / argument).resolve(), (self._linkedin / argument).resolve()
        if resume.is_relative_to(self._resume / "out") and resume.suffix.lower() == ".pdf" and resume.is_file():
            return resume
        if media.is_relative_to(self._linkedin / "media") and media.suffix.lower() in MEDIA_TYPES and media.is_file():
            return media
        raise BrowserError(
            f'Expected a file in out/ (.pdf) or media/ ({", ".join(MEDIA_TYPES)}), received "{argument}"'
        )

    def text(self, argument: str) -> str:
        """The exact text of a post, comment or message the agent wrote to a file."""
        path = (self._linkedin / argument).resolve()
        inside = any(path.is_relative_to(self._linkedin / folder) for folder in TEXT_FOLDERS)
        if not inside or path.suffix.lower() != ".txt" or not path.is_file():
            raise BrowserError(f'Expected a .txt in {" or ".join(TEXT_FOLDERS)}, received "{argument}"')
        return path.read_text(encoding="utf-8").strip()


def do_press(page: Any, key: str) -> str:
    """Presses a key, for example Enter in a search box or Escape on a popup."""
    page.keyboard.press(key)
    return f"pressed {key}"


def do_wait(page: Any, seconds: int) -> str:
    """Waits for a slow page, at most MAX_WAIT_SECONDS."""
    seconds = min(seconds, MAX_WAIT_SECONDS)
    page.wait_for_timeout(seconds * 1000)
    return f"waited {seconds}s"


def signed_in(site: str, final_address: str) -> bool:
    """Whether the address a site ended on shows a signed-in profile (it did not send the visitor to sign in).

    >>> signed_in("linkedIn", "https://www.linkedin.com/feed/")
    True
    >>> signed_in("linkedIn", "https://www.linkedin.com/authwall?trk=x")
    False
    """
    return not any(marker in final_address.lower() for marker in SIGN_IN_CHECKS[site][1])


def do_login_check(page: Any) -> str:
    """One line per job site: signed in, or signed out with where the site sent the visitor."""
    lines = []
    for site, (address, _) in SIGN_IN_CHECKS.items():
        try:
            page.goto(address, wait_until="domcontentloaded")
            page.wait_for_timeout(SETTLE_MILLISECONDS)
        except Exception as error:  # a site that does not load is reported, the others are still checked
            lines.append(f"{site}: unknown ({str(error).splitlines()[0][:80]})")
            continue
        shows_link = site in SIGN_IN_LINK_TEXT and SIGN_IN_LINK_TEXT[site] in page.inner_text("body").splitlines()
        if signed_in(site, page.url) and not shows_link:
            lines.append(f"{site}: signed in")
        else:
            lines.append(f"{site}: SIGNED OUT (landed on {page.url}{', it shows the sign-in link' if shows_link else ''})")
    return "\n".join(lines)


def do_read(page: Any, part: int = 1) -> str:
    """One part of the page's text, at a size an agent can read, saying when there is more."""
    text = str(page.inner_text("body"))
    parts = max(1, -(-len(text) // READ_LIMIT))
    if not 1 <= part <= parts:
        raise BrowserError(f"Expected a part from 1 to {parts}, received {part}.")
    piece = text[(part - 1) * READ_LIMIT : part * READ_LIMIT]
    return piece if part == parts else f"{piece}\n(part {part} of {parts}: `read {part + 1}` goes on)"


def do_open(page: Any, address: str) -> str:
    """Goes to a page and lists what can be used on it."""
    page.goto(address, wait_until="domcontentloaded")
    return snapshot(page)


def endpoint(port: int = DEBUG_PORT) -> str:
    """The address Playwright attaches to."""
    return f"http://127.0.0.1:{port}"


def is_running(port: int = DEBUG_PORT) -> bool:
    """Whether the browser window started by `start` is open."""
    try:
        with urllib.request.urlopen(f"{endpoint(port)}/json/version", timeout=2):
            return True
    except OSError:
        return False


def find_browser(paths: tuple[str, ...] = BROWSER_PATHS) -> str:
    """The browser to open: ORBIT_BROWSER_EXE, else the first Edge or Chrome installed."""
    named = os.environ.get(BROWSER_VARIABLE)
    candidates = (named, *paths) if named else paths
    for candidate in candidates:
        if Path(candidate).is_file():
            return candidate
    raise BrowserError(f"No Edge or Chrome found. Set {BROWSER_VARIABLE} to the browser's .exe.")


def start(launch: Callable[[list[str]], None] = subprocess.Popen, running: Callable[[], bool] = is_running) -> str:
    """Opens the window with the signed-in profile unless it is already open."""
    if running():
        return "already open"
    PROFILE_FOLDER.mkdir(parents=True, exist_ok=True)
    launch([find_browser(), f"--remote-debugging-port={DEBUG_PORT}", f"--user-data-dir={PROFILE_FOLDER}",
            *WINDOW_FLAGS, "--no-first-run", "--no-default-browser-check", "about:blank"])
    deadline = time.monotonic() + START_TIMEOUT_SECONDS
    while time.monotonic() < deadline:
        if running():
            return "opened: the user signs in to each site in this window once"
        time.sleep(0.5)
    raise BrowserError("The browser did not open in time.")


@contextmanager
def agent_tabs() -> Iterator[AgentTabs]:
    """The tabs of the agent this copy of the script belongs to, through Playwright."""
    if not is_running():
        raise BrowserError("The browser is not open: run `start` first.")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as error:
        raise BrowserError("Playwright is missing: run `pip install playwright`.") from error
    with sync_playwright() as playwright:
        browser = playwright.chromium.connect_over_cdp(endpoint())
        yield AgentTabs(browser, TABS_FOLDER, owner_name(Path(__file__).resolve()))


def stop() -> str:
    """Closes the agent's tabs, and the browser too unless another agent is using it; the sessions stay saved."""
    with agent_tabs() as tabs:
        if tabs.close_all():
            return "closed your tabs; the browser stays open for the other agent"
        tabs.close_browser()
    return "closed"


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    """The command line: one command and, for most, the control number and what to put in it."""
    parser = argparse.ArgumentParser(description="Drive the applier's own browser, which can attach files.")
    parser.add_argument("command", choices=["start", "stop", "open", "snapshot", "fill", "fill-file", "select", "pick", "click",
                                            "upload", "read", "scroll", "press", "wait", "login-check", "close-tab"])
    parser.add_argument("target", nargs="?", help="The page address for open, the part for read, the screens for scroll, "
                        "else the control number")
    parser.add_argument("value", nargs="?", help="The text for fill and pick, the option for select, the file for upload and fill-file")
    parser.add_argument("option", nargs="?", help="The exact option for pick, when several match")
    return parser.parse_args(argv)


def number(argument: str | None, meaning: str, default: int | None = None) -> int:
    """A whole number of the command line.

    >>> number("3", "a number of seconds"), number(None, "the part to read", 1)
    (3, 1)
    """
    if argument is None and default is not None:
        return default
    if argument is None or not argument.isdigit():
        raise BrowserError(f'Expected {meaning}, received "{argument or ""}".')
    return int(argument)


def run_on_page(arguments: argparse.Namespace, page: Any, files: SharedFiles) -> str:
    """Runs a command that works on the open page."""
    command, target, value = arguments.command, arguments.target, arguments.value
    if command == "press":
        if target is None:
            raise BrowserError("press needs a key name, for example Enter.")
        return noting_new_tabs(page, lambda: do_press(page, target))
    actions: dict[str, Callable[[], str]] = {
        "open": lambda: do_open(page, target),
        "snapshot": lambda: snapshot(page),
        "login-check": lambda: do_login_check(page),
        "read": lambda: do_read(page, number(target, "the part of the text to read", 1)),
        "wait": lambda: do_wait(page, number(target, "a number of seconds")),
        "scroll": lambda: do_scroll(page, number(target, "how many screens to scroll", 1),
                                    number(value, "the number of a control") if value else None),
    }
    return actions[command]() if command in actions else run_on_control(arguments, page, files)


def run_on_control(arguments: argparse.Namespace, page: Any, files: SharedFiles) -> str:
    """Runs a command that works on one numbered control of the page."""
    command, target, value = arguments.command, arguments.target, arguments.value
    ref = number(target, "the control's number from the snapshot")
    if command == "click":
        return noting_new_tabs(page, lambda: do_click(page, ref))
    if value is None:
        raise BrowserError(f"{command} needs a value after the number.")
    if command == "pick":
        return do_pick(page, ref, value, arguments.option)
    if command == "upload":
        return do_upload(page, ref, files.attachment(value))
    if command == "fill-file":
        return do_fill(page, ref, files.text(value))
    return do_fill(page, ref, value) if command == "fill" else do_select(page, ref, value)


def main(argv: list[str], files: SharedFiles) -> int:
    """Runs the command line and prints its answer; exit code 2 when the request cannot be done."""
    arguments = parse_arguments(argv)
    try:
        if arguments.command in ("start", "stop"):
            print(start() if arguments.command == "start" else stop())
        else:
            with agent_tabs() as tabs:
                print(tabs.close_current() if arguments.command == "close-tab"
                      else run_on_page(arguments, tabs.current(), files))
    except BrowserError as error:
        print(f"error: {error}")
        return 2
    return 0


def use_utf8_output(stream: Any = None) -> None:
    """Makes the output UTF-8: a Windows console would fail on the accents of a page or a file name.

    >>> use_utf8_output()
    """
    stream = stream or sys.stdout
    if hasattr(stream, "reconfigure"):
        stream.reconfigure(encoding="utf-8")


if __name__ == "__main__":
    use_utf8_output()
    sys.exit(main(sys.argv[1:], SharedFiles.from_environment()))
