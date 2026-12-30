"""common/log_text.py: request text cannot start a new log entry."""

import pytest

from common.log_text import one_line


@pytest.mark.parametrize("raw", ["a\nERROR forged", "a\rERROR forged", "a\r\nERROR forged"])
def test_line_breaks_are_removed(raw):
    out = one_line(raw)
    assert len(out.splitlines()) == 1 and out.startswith("a") and out.endswith("ERROR forged")


def test_other_values_are_logged_as_text():
    assert one_line("محاضرة.pdf") == "محاضرة.pdf"
    assert one_line(None) == "None"
