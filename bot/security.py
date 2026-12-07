"""Small helpers that keep credentials out of logs."""

from __future__ import annotations

import re

_BOT_TOKEN_RE = re.compile(r"bot\d+:[A-Za-z0-9_-]+")
_POSTGRES_URL_RE = re.compile(r"postgres(?:ql)?://\S+", re.IGNORECASE)


def redact(text: str, *secrets: str) -> str:
    """Replace known secrets and credential-looking fragments in ``text``."""

    for secret in secrets:
        if secret:
            text = text.replace(secret, "<redacted>")
    text = _BOT_TOKEN_RE.sub("bot<redacted>", text)
    text = _POSTGRES_URL_RE.sub("postgresql://<redacted>", text)
    return text
