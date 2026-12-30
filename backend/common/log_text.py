"""Text from a request, made safe for a log line."""

from __future__ import annotations

from typing import Any


def one_line(value: Any) -> str:
    """No line breaks, so a caller cannot forge extra log entries."""
    return str(value).replace("\r", " ").replace("\n", " ")
