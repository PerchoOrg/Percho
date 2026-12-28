"""pull-bgm.sh must not take a track that is there for one that is not (phase1402)."""

import re
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "pull-bgm.sh"


def test_no_list_is_piped_into_a_grep_that_leaves_early():
    """`echo "$list" | grep -q` under pipefail fails now and then for a name that is in the list."""
    lines = [
        line for line in SCRIPT.read_text().splitlines() if not line.lstrip().startswith("#")
    ]
    assert not [line for line in lines if re.search(r"\|\s*grep\s+-\w*q", line)]
