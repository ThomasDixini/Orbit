"""What an agent can see and use on a page: the numbered list of its controls and the actions on one of them.

Used by `apply_browser.py`, which is the command line. Sites hide the real field behind a drawn one, so the list
is built from what a person sees, not only from what the browser calls visible.
"""

from __future__ import annotations

import time
import unicodedata
from pathlib import Path
from typing import Any

CLICK_TIMEOUT_MS = 8000
SNAPSHOT_ATTEMPTS = 4
TYPING_DELAY_MS = 60
OPTIONS_TIMEOUT_SECONDS = 10
OPTIONS_POLL_MS = 500
MAX_LISTED_OPTIONS = 40
MAX_SCREENS = 10
SCROLL_SETTLE_MS = 1200
REF_ATTRIBUTE = "data-orbit-ref"
OPTION_SELECTOR = "[role=option]:visible, .pac-item:visible"
CHOICE_TYPES = ("radio", "checkbox")

# Marks every visible control with a number and describes it.
# - File fields count even when the site hides them behind a styled button.
# - A radio or checkbox counts when the box around it shows: LinkedIn keeps the real field at 0x0 and draws its own.
#   LinkedIn also names both radios after the question, so the option is read from the text beside each one.
# - A searchable list (combobox) shows its choice next to an empty field, so the choice is read from there.
# - A password field is listed without its value, so the agent never reads it.
# - What the site writes beside a field ("Valor inválido") is read with it: LinkedIn refuses to leave the page and
#   says why only there. A choice has it after its group; the live character counter is left out.
# - LinkedIn keeps its post window inside a shadow root and writes in a contenteditable box: both are looked into.
SNAPSHOT_SCRIPT = """(start) => {
  const selector = 'input,textarea,select,button,a[href],[role=button],[role=checkbox],[role=radio],[role=switch],'
    + '[role=combobox],[role=option],[contenteditable=true]';
  const radios = 'input[type=radio],[role=radio]';
  const choices = radios + ',input[type=checkbox],[role=checkbox],[role=switch]';
  const within = (root) => [...root.querySelectorAll('*')].flatMap(
    (element) => [element, ...(element.shadowRoot ? within(element.shadowRoot) : [])]);
  const tidy = (text, limit) => (text || '').trim().replace(/\\s+/g, ' ').slice(0, limit);
  const drawn = (element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
  };
  const shown = (element) => drawn(element) || element.type === 'file'
    || (element.matches(choices) && element.parentElement !== null && drawn(element.parentElement));
  const byId = (element, ids) => (ids || '').split(' ').filter(Boolean)
    .map((id) => element.getRootNode().getElementById(id)).filter(Boolean).map((found) => found.innerText).join(' ');
  const beside = (radio) => {
    for (let box = radio.parentElement; box && box.querySelectorAll(radios).length === 1; box = box.parentElement) {
      if (tidy(box.innerText, 1)) return box.innerText;
    }
    return '';
  };
  const question = (radio) => {
    const group = radio.closest('fieldset,[role=radiogroup]');
    const legend = group && group.querySelector('legend');
    return (legend && legend.innerText) || (group && (byId(group, group.getAttribute('aria-labelledby'))
      || group.getAttribute('aria-label'))) || radio.getAttribute('aria-label') || '';
  };
  const ownName = (element) => (element.labels && element.labels[0] && element.labels[0].innerText.trim())
    || element.getAttribute('aria-label') || byId(element, element.getAttribute('aria-labelledby'))
    || element.placeholder || element.innerText || element.name || '';
  const radioName = (radio) => {
    const label = radio.labels && radio.labels[0] ? tidy(radio.labels[0].innerText, 80) : '';
    const option = label || tidy(beside(radio), 80) || tidy(ownName(radio), 80);
    const asked = tidy(question(radio), 160);
    return !asked || option.includes(asked) || asked === option ? option : asked + ': ' + option;
  };
  const chosen = (element) => {
    if (element.type === 'password' || element.matches(choices)) return '';
    if (element.value || element.getAttribute('role') !== 'combobox') return String(element.value || '');
    for (let box = element, level = 0; box && level < 4; box = box.parentElement, level += 1) {
      if (tidy(box.innerText, 1)) return tidy(box.innerText, 60);
    }
    return '';
  };
  const after = (group) => {
    for (let box = group, level = 0; box && level < 3; box = box.parentElement, level += 1) {
      if (box.nextElementSibling) return box.nextElementSibling.matches('script,style') ? null : box.nextElementSibling;
    }
    return null;
  };
  const remark = (element) => {
    const group = element.matches(radios) && element.closest('fieldset,[role=radiogroup]');
    const ids = (element.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    const boxes = group ? [after(group)] : ids.map((id) => element.getRootNode().getElementById(id));
    return boxes.filter((box) => box && !box.querySelector(selector))
      .flatMap((box) => [box, ...box.querySelectorAll('*')])
      .filter((part) => !part.children.length && !part.closest('[aria-live]')).map((part) => part.innerText).join(' ');
  };
  const kind = (element) => element.getAttribute('role') === 'combobox' ? 'combobox'
    : element.type || element.getAttribute('role') || (element.isContentEditable ? 'textbox' : '');
  const found = [];
  for (const element of within(document).filter((candidate) => candidate.matches(selector))) {
    if (element.type === 'hidden' || !shown(element)) continue;
    const field = element.matches('input,textarea,select');
    const ref = start + found.length;
    element.setAttribute('data-orbit-ref', String(ref));
    found.push({
      ref, tag: element.tagName.toLowerCase(), type: kind(element),
      label: element.matches(radios) ? radioName(element) : tidy(ownName(element), field ? 160 : 80),
      value: chosen(element).slice(0, 60),
      checked: element.checked === true || element.getAttribute('aria-checked') === 'true',
      disabled: element.disabled === true, required: element.required === true,
      remark: tidy(remark(element), 120),
    });
  }
  return found;
}"""


class BrowserError(Exception):
    """Something the agent asked for cannot be done; the message says what to do instead."""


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
            (f"the site says: {entry.get('remark')}", bool(entry.get("remark"))),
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


def control_type(target: Any) -> str:
    """What kind of field a control is: text, password, radio, file..."""
    return str(target.evaluate("(element) => element.type || ''"))


def refuse_password(target: Any) -> None:
    """Passwords are the user's to type; the agent never fills one."""
    if control_type(target) == "password":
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
    if control_type(target) in CHOICE_TYPES:
        return click_choice(target, ref)
    try:
        target.click(timeout=CLICK_TIMEOUT_MS)
    except Exception:  # Playwright's own timeout/intercept errors: a covered button still takes a script click
        target.evaluate("(element) => element.click()")
        return f"clicked [{ref}] (the page covered it, so it was clicked from the page)"
    return f"clicked [{ref}]"


def click_choice(target: Any, ref: int) -> str:
    """Clicks a radio or checkbox from the page, since the drawn one covers it, and says how it ended.

    Both happen in one step: LinkedIn draws the field anew after the click, and the old one is gone.
    """
    marked = target.evaluate("(element) => { element.click(); return element.checked; }")
    return f"clicked [{ref}]: it is now {'checked' if marked else 'NOT checked'}"


def do_pick(page: Any, ref: int, text: str, option: str | None = None) -> str:
    """Types in a searchable list, waits for what it offers and clicks the option, all before the list closes.

    With an empty text nothing is typed, so the list opens whole and the error that follows names its options.
    """
    target = control(page, ref)
    refuse_password(target)
    if text and target.evaluate("(element) => element.matches('input')"):
        target.fill("")
        target.press_sequentially(text, delay=TYPING_DELAY_MS)
    else:
        target.click(timeout=CLICK_TIMEOUT_MS)
    chosen, label = wait_for_option(page, option or text)
    chosen.click(timeout=CLICK_TIMEOUT_MS)
    return f'picked "{label}" in [{ref}]'


def offered(page: Any) -> list[tuple[Any, str]]:
    """The options an open list shows, each with its text."""
    options = []
    for frame in page.frames:
        found = frame.locator(OPTION_SELECTOR)
        options += [(found.nth(index), " ".join(text.split())) for index, text in enumerate(found.all_inner_texts())]
    return options


def wait_for_option(page: Any, wanted: str) -> tuple[Any, str]:
    """The option that matches, once the list stops changing; fails naming what the list offers instead."""
    deadline = time.monotonic() + OPTIONS_TIMEOUT_SECONDS
    labels: list[str] = []
    while time.monotonic() < deadline:
        page.wait_for_timeout(OPTIONS_POLL_MS)
        options = offered(page)
        settled = labels == [label for _, label in options]
        labels = [label for _, label in options]
        matches = matching(labels, wanted) if settled else []
        if len(matches) == 1:
            return options[matches[0]]
        if matches:
            break
    raise BrowserError(
        f'No single option is "{wanted}". The list offers: {"; ".join(labels[:MAX_LISTED_OPTIONS]) or "nothing"}. '
        'Repeat with the exact one: pick <number> "<what to type>" "<option>".'
    )


def matching(labels: list[str], wanted: str) -> list[int]:
    """Which options are the wanted one: the same text, else every one that has all its words.

    >>> matching(["Brasil +55", "Brunei +673"], "brasil")
    [0]
    >>> matching(["São José, SC", "São José, SP", "São José"], "sao jose")
    [2]
    """
    asked = plain(wanted)
    exact = [index for index, label in enumerate(labels) if plain(label) == asked]
    if exact:
        return exact[:1]
    words = asked.replace(",", " ").split()
    return [index for index, label in enumerate(labels) if all(word in plain(label) for word in words)]


def plain(text: str) -> str:
    """The text without case, accents or extra spaces.

    >>> plain(" São  Paulo ")
    'sao paulo'
    """
    bare = unicodedata.normalize("NFKD", text.casefold())
    return " ".join("".join(letter for letter in bare if not unicodedata.combining(letter)).split())


def do_scroll(page: Any, screens: int, ref: int | None = None) -> str:
    """Turns the mouse wheel down, so a page loads the comments or jobs further down.

    The wheel moves the part of the page under the pointer: the middle, or a control when the list is on a side.
    """
    screens = min(max(screens, 1), MAX_SCREENS)
    width, height = page.evaluate("[innerWidth, innerHeight]")
    box = control(page, ref).bounding_box() if ref is not None else None
    spot = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2) if box else (width / 2, height / 2)
    page.mouse.move(*spot)
    for _ in range(screens):
        page.mouse.wheel(0, height)
        page.wait_for_timeout(SCROLL_SETTLE_MS)
    return f"scrolled {screens} screens down: take a new snapshot"


def do_upload(page: Any, ref: int, file: Path) -> str:
    """Attaches the file to a file field, or to the file dialog a button opens."""
    target = control(page, ref)
    if control_type(target) == "file":
        target.set_input_files(str(file))
    else:
        with page.expect_file_chooser() as chooser:
            target.click()
        chooser.value.set_files(str(file))
    return f"attached {file.name} to [{ref}]"
