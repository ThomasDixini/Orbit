"""The tabs of the shared browser that belong to one agent, so two agents can work at the same time.

Every agent runs its own copy of `apply_browser.py` against the same signed-in browser. Each one gets a window of
its own and works on the newest tab that window led to; a link that opens another tab ("apply on the company
site") moves the agent there. The browser lists its tabs in no useful order, so the tabs are told apart by their
ids, kept in one small file per agent.
"""

from __future__ import annotations

import json
import os
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from page_controls import BrowserError

OWNER_VARIABLE = "ORBIT_BROWSER_OWNER"
SHARED_OWNER = "shared"
NEW_TAB_MILLISECONDS = 1000


def owner_name(script: Path) -> str:
    """Whose tabs a script works on: the agent whose folder holds it, or one shared owner outside any agent.

    >>> owner_name(Path("Agents/agent-72b4/.claude/skills/orbit-job-applier/apply_browser.py"))
    'agent-72b4'
    >>> owner_name(Path("integrations/openbot/orbit-job-applier/apply_browser.py"))
    'shared'
    """
    named = os.environ.get(OWNER_VARIABLE) or next(
        (part for part in script.parts if part.startswith("agent-")), SHARED_OWNER
    )
    return re.sub(r"[^\w-]", "", named) or SHARED_OWNER


def tab_ids(context: Any, page: Any) -> tuple[str, str]:
    """The id of a tab and of the tab that opened it (empty when none did)."""
    session = context.new_cdp_session(page)
    info = session.send("Target.getTargetInfo")["targetInfo"]
    session.detach()
    return info["targetId"], info.get("openerId", "")


class AgentTabs:
    """The open tabs of one agent, oldest first."""

    def __init__(self, browser: Any, folder: Path, owner: str) -> None:
        self._browser = browser
        self._context = browser.contexts[0]
        self._folder = folder
        self._record = folder / f"{owner}.json"

    def current(self) -> Any:
        """The agent's newest tab, in a new window when it has none."""
        live = self._live()
        mine = self._mine(live)
        if mine:
            self._save(mine)
            return live[mine[-1]][0]
        page = self._new_window()
        self._save([tab_ids(self._context, page)[0]])
        return page

    def close_current(self) -> str:
        """Closes the newest tab, so the agent is back on the one that opened it."""
        live = self._live()
        mine = self._mine(live)
        if len(mine) < 2:
            raise BrowserError("There is no other tab to go back to: use `open` to go somewhere else.")
        live[mine[-1]][0].close()
        self._save(mine[:-1])
        return f"closed the tab, back on {live[mine[-2]][0].url}"

    def close_all(self) -> bool:
        """Closes the agent's tabs; answers whether another agent still has some open."""
        live = self._live()
        mine = self._mine(live)
        others = {tab for record in self._folder.glob("*.json") if record != self._record for tab in read_ids(record)}
        in_use = bool(others & live.keys())
        if in_use:
            for tab in mine:
                live[tab][0].close()
        self._record.unlink(missing_ok=True)
        return in_use

    def close_browser(self) -> None:
        """Closes the whole browser."""
        self._browser.new_browser_cdp_session().send("Browser.close")

    def _live(self) -> dict[str, tuple[Any, str]]:
        """Every open tab by its id, with the id of the tab that opened it."""
        found = {}
        for page in self._context.pages:
            tab, opener = tab_ids(self._context, page)
            found[tab] = (page, opener)
        return found

    def _mine(self, live: dict[str, tuple[Any, str]]) -> list[str]:
        """The recorded tabs still open, then the ones they opened since."""
        recorded = read_ids(self._record)
        family = list(recorded)
        for tab in family:  # grows while it is walked, so the tabs a new tab opened are found too
            family += [other for other, (_, opener) in live.items() if opener == tab and other not in family]
        return [tab for tab in family if tab in live]

    def _new_window(self) -> Any:
        """A window of the agent's own, which keeps working behind the others."""
        with self._context.expect_page() as opened:
            self._browser.new_browser_cdp_session().send(
                "Target.createTarget", {"url": "about:blank", "newWindow": True}
            )
        return opened.value

    def _save(self, tabs: list[str]) -> None:
        self._folder.mkdir(parents=True, exist_ok=True)
        self._record.write_text(json.dumps(tabs), encoding="utf-8")


def read_ids(record: Path) -> list[str]:
    """The tab ids of a record; none when it is missing or half written.

    >>> read_ids(Path("missing.json"))
    []
    """
    try:
        ids = json.loads(record.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [tab for tab in ids if isinstance(tab, str)] if isinstance(ids, list) else []


def noting_new_tabs(page: Any, act: Callable[[], str]) -> str:
    """Runs a click or key press and says so when it opened another tab, where the next command will work."""
    opened: list[Any] = []
    page.context.on("page", opened.append)
    answer = act()
    if not page.is_closed():
        page.wait_for_timeout(NEW_TAB_MILLISECONDS)
    if not opened:
        return answer
    return f"{answer}\na new tab opened: the next commands work there (`close-tab` comes back to this one)"
