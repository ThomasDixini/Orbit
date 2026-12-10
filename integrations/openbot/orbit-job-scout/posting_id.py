"""Gives a job page with no id of its own a stable Orbit id, so seeing it again updates the same posting.

Usage:
    python posting_id.py "https://careers.acme.test/jobs/backend-dotnet?utm_source=google"

Prints `web-<16 hex characters>`, the same for the same page whatever tracking parameters the link has.
"""

from __future__ import annotations

import hashlib
import sys
import urllib.parse

TRACKING_PARAMETERS = {"ref", "src", "source", "trk", "trackingid", "gh_src", "lever-source", "lever-origin"}


def canonical_url(url: str) -> str:
    """The page address without fragment, tracking parameters, trailing slash or case in the host.

    >>> canonical_url("HTTPS://Careers.Acme.test/jobs/1/?utm_source=x&id=7#apply")
    'https://careers.acme.test/jobs/1?id=7'
    """
    parts = urllib.parse.urlsplit(url.strip())
    query = [
        (key, value)
        for key, value in urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
        if not key.lower().startswith("utm_") and key.lower() not in TRACKING_PARAMETERS
    ]
    path = parts.path.rstrip("/") or "/"
    return urllib.parse.urlunsplit(
        (parts.scheme.lower(), parts.netloc.lower(), path, urllib.parse.urlencode(query), "")
    )


def web_id(url: str) -> str:
    """The Orbit id of a job page found on the open web.

    >>> web_id("https://careers.acme.test/jobs/1") == web_id("https://careers.acme.test/jobs/1/?utm_source=g")
    True
    """
    digest = hashlib.sha256(canonical_url(url).encode("utf-8")).hexdigest()
    return f"web-{digest[:16]}"


def main(argv: list[str] | None = None) -> int:
    """Prints the id of the one URL given; exit code 2 without exactly one absolute http(s) URL."""
    arguments = sys.argv[1:] if argv is None else argv
    if len(arguments) != 1 or urllib.parse.urlsplit(arguments[0].strip()).scheme not in ("http", "https"):
        print('Usage: python posting_id.py "<absolute http(s) job page URL>"')
        return 2
    print(web_id(arguments[0]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
