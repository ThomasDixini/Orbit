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
    python apply_browser.py click 12                   # clicks button, link, checkbox or radio 12
    python apply_browser.py upload 4 "out/Ana Lima - Acme - li-1.pdf"   # attaches the PDF to file field 4
    python apply_browser.py read                       # the text of the page, to read messages and questions
    python apply_browser.py press Enter                # presses a key (Enter in a search box, Escape on a popup...)
    python apply_browser.py wait 3                     # waits up to 30 seconds for the page to settle
    python apply_browser.py login-check                # which job sites are signed in and which are not
    python apply_browser.py stop                       # closes the window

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

DEBUG_PORT = 9333
START_TIMEOUT_SECONDS = 20
READ_LIMIT = 6000
CLICK_TIMEOUT_MS = 8000
MAX_WAIT_SECONDS = 30
SETTLE_MILLISECONDS = 2000
SNAPSHOT_ATTEMPTS = 4
RESUME_FOLDER_VARIABLE = "ORBIT_RESUME_DIR"
LINKEDIN_FOLDER_VARIABLE = "ORBIT_LINKEDIN_DIR"
BROWSER_VARIABLE = "ORBIT_BROWSER_EXE"
MEDIA_TYPES = (".png", ".jpg", ".jpeg", ".pdf")
TEXT_FOLDERS = ("posts", "drafts")
DEFAULT_RESUME_FOLDER = Path.home() / "OpenBot" / "Shared" / "resume"
DEFAULT_LINKEDIN_FOLDER = Path.home() / "OpenBot" / "Shared" / "linkedin"
PROFILE_FOLDER = Path.home() / "OpenBot" / "Shared" / "browser-profile"
BROWSER_PATHS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
)
REF_ATTRIBUTE = "data-orbit-ref"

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

# Marks every visible control with a number and describes it. File fields count even when the site hides them
# behind a styled button, and a password field is listed without its value so the agent never reads it. LinkedIn
# keeps its post window inside a shadow root and writes in a contenteditable box, so both are looked into.
SNAPSHOT_SCRIPT = """(start) => {
  const found = [];
  const selector = 'input,textarea,select,button,a[href],[role=button],[role=checkbox],[role=radio],[role=combobox],'
    + '[contenteditable=true]';
  const within = (root) => [...root.querySelectorAll('*')].flatMap(
    (element) => [element, ...(element.shadowRoot ? within(element.shadowRoot) : [])]);
  let next = start;
  for (const element of within(document).filter((candidate) => candidate.matches(selector))) {
    const box = element.getBoundingClientRect();
    const isFile = element.type === 'file';
    const shown = box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
    if (element.type === 'hidden' || (!shown && !isFile)) continue;
    const named = (element.labels && element.labels[0] && element.labels[0].innerText)
      || element.getAttribute('aria-label') || element.placeholder || element.innerText || element.name || '';
    element.setAttribute('data-orbit-ref', String(next));
    found.push({
      ref: next, tag: element.tagName.toLowerCase(), type: element.type || element.getAttribute('role') || (element.isContentEditable ? 'textbox' : ''),
      label: named.trim().replace(/\\s+/g, ' ').slice(0, 80),
      value: element.type === 'password' ? '' : String(element.value || '').slice(0, 60),
      checked: element.checked === true, disabled: element.disabled === true, required: element.required === true,
    });
    next += 1;
  }
  return found;
}"""


class BrowserError(Exception):
    """Something the agent asked for cannot be done; the message says what to do instead."""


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
        apply_browser.BrowserError: Expected a file in out/ (.pdf) or media/ (...), received "../secrets.txt"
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


def describe(entry: dict[str, Any]) -> str:
    """One line for a control the snapshot found: its number, what it is and what it holds.

    >>> describe({"ref": 3, "tag": "input", "type": "text", "label": "Phone", "value": "", "checked": False,
    ...           "disabled": False, "required": True})
    '[3] input text "Phone" (required)'
    """
    kind = f"{entry['tag']} {entry['type']}".strip() if entry["type"] else entry["tag"]
    notes = [
        text
        for text, applies in (
            (f"value: {entry['value']}", bool(entry["value"]) and entry["type"] != "file"),
            ("checked", entry["checked"]),
            ("disabled", entry["disabled"]),
            ("required", entry["required"]),
        )
        if applies
    ]
    return f'[{entry["ref"]}] {kind} "{entry["label"]}"' + (f" ({', '.join(notes)})" if notes else "")


def collect(page: Any) -> list[dict[str, Any]]:
    """Every control of every frame, numbered from 1."""
    entries: list[dict[str, Any]] = []
    for frame in page.frames:
        entries += frame.evaluate(SNAPSHOT_SCRIPT, len(entries) + 1)
    return entries


def snapshot(page: Any) -> str:
    """The page's address and title, then every control with its number, across the page's frames.

    A page that is still redirecting destroys the frame mid-read, so the read waits for it to settle and retries.
    """
    for attempt in range(SNAPSHOT_ATTEMPTS):
        page.wait_for_load_state("domcontentloaded")
        try:
            entries = collect(page)
            break
        except Exception as error:  # Playwright raises its own Error type, which this script does not import
            if "context was destroyed" not in str(error) or attempt == SNAPSHOT_ATTEMPTS - 1:
                raise
    lines = [f"{page.url} | {page.title()}"] + [describe(entry) for entry in entries]
    return "\n".join(lines if entries else lines + ["(nothing to click or fill here)"])


def control(page: Any, ref: int) -> Any:
    """The control numbered in the latest snapshot; fails when the page changed since."""
    for frame in page.frames:
        found = frame.locator(f'[{REF_ATTRIBUTE}="{ref}"]')
        if found.count() == 1:
            return found
    raise BrowserError(f"Control {ref} is not on the page any more: take a new snapshot.")


def refuse_password(target: Any) -> None:
    """Passwords are the user's to type; the agent never fills one."""
    if target.evaluate("(element) => element.type") == "password":
        raise BrowserError("This is a password field. Hand the window to the user to sign in.")


def do_fill(page: Any, ref: int, text: str) -> str:
    """Types text into a field, replacing what it held."""
    target = control(page, ref)
    refuse_password(target)
    target.fill(text)
    return f"filled [{ref}]"


def do_select(page: Any, ref: int, option: str) -> str:
    """Picks an option of a list by its visible text."""
    control(page, ref).select_option(label=option)
    return f"selected {option} in [{ref}]"


def do_click(page: Any, ref: int) -> str:
    """Clicks a button, link, checkbox or radio; when something covers it, clicks it from the page itself."""
    target = control(page, ref)
    try:
        target.click(timeout=CLICK_TIMEOUT_MS)
    except Exception:  # Playwright's own timeout/intercept errors: a covered button still takes a script click
        target.evaluate("(element) => element.click()")
        return f"clicked [{ref}] (the page covered it, so it was clicked from the page)"
    return f"clicked [{ref}]"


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


def do_upload(page: Any, ref: int, file: Path) -> str:
    """Attaches the file to a file field, or to the file dialog a button opens."""
    target = control(page, ref)
    if target.evaluate("(element) => element.type") == "file":
        target.set_input_files(str(file))
    else:
        with page.expect_file_chooser() as chooser:
            target.click()
        chooser.value.set_files(str(file))
    return f"attached {file.name} to [{ref}]"


def do_read(page: Any) -> str:
    """The text of the page, cut at a size an agent can read."""
    return str(page.inner_text("body"))[:READ_LIMIT]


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
            "--no-first-run", "--no-default-browser-check", "about:blank"])
    deadline = time.monotonic() + START_TIMEOUT_SECONDS
    while time.monotonic() < deadline:
        if running():
            return "opened: the user signs in to each site in this window once"
        time.sleep(0.5)
    raise BrowserError("The browser did not open in time.")


@contextmanager
def attached() -> Iterator[Any]:
    """The newest tab of the running window, through Playwright."""
    if not is_running():
        raise BrowserError("The browser is not open: run `start` first.")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as error:
        raise BrowserError("Playwright is missing: run `pip install playwright`.") from error
    with sync_playwright() as playwright:
        browser = playwright.chromium.connect_over_cdp(endpoint())
        pages = browser.contexts[0].pages
        yield pages[-1] if pages else browser.contexts[0].new_page()


def stop() -> str:
    """Closes the window, which keeps the sessions in the profile."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        browser = playwright.chromium.connect_over_cdp(endpoint())
        browser.new_browser_cdp_session().send("Browser.close")
    return "closed"


def parse_arguments(argv: list[str]) -> argparse.Namespace:
    """The command line: one command and, for most, the control number and what to put in it."""
    parser = argparse.ArgumentParser(description="Drive the applier's own browser, which can attach files.")
    parser.add_argument("command", choices=["start", "stop", "open", "snapshot", "fill", "fill-file", "select", "click", "upload", "read",
                                            "press", "wait", "login-check"])
    parser.add_argument("target", nargs="?", help="The page address for open, else the control number")
    parser.add_argument("value", nargs="?", help="The text for fill, the option for select, the file for upload and fill-file")
    return parser.parse_args(argv)


def run_on_page(arguments: argparse.Namespace, page: Any, files: SharedFiles) -> str:
    """Runs a command that works on the open page."""
    command, target, value = arguments.command, arguments.target, arguments.value
    if command == "open":
        return do_open(page, target)
    if command == "snapshot":
        return snapshot(page)
    if command == "read":
        return do_read(page)
    if command == "login-check":
        return do_login_check(page)
    if command == "press":
        if target is None:
            raise BrowserError("press needs a key name, for example Enter.")
        return do_press(page, target)
    if command == "wait":
        if target is None or not target.isdigit():
            raise BrowserError("wait needs a number of seconds.")
        return do_wait(page, int(target))
    return run_on_control(arguments, page, files)


def run_on_control(arguments: argparse.Namespace, page: Any, files: SharedFiles) -> str:
    """Runs a command that works on one numbered control of the page."""
    command, target, value = arguments.command, arguments.target, arguments.value
    if target is None or not target.isdigit():
        raise BrowserError(f"{command} needs the control's number from the snapshot.")
    ref = int(target)
    if command == "click":
        return do_click(page, ref)
    if value is None:
        raise BrowserError(f"{command} needs a value after the number.")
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
            with attached() as page:
                print(run_on_page(arguments, page, files))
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
