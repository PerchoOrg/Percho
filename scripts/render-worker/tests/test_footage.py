"""A shot cut from an agent's video (phase457)."""
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import footage  # noqa: E402


def test_steadiest_start_finds_the_calm_window_clear_of_the_edges():
    # 10 s at 6 fps: shaky everywhere except 6–9 s.
    changes = np.full(59, 30.0)
    changes[36:54] = 2.0
    assert footage.steadiest_start(changes, 10.0, 3.0) == 6.0


def test_steadiest_start_on_a_video_too_short_for_the_edges():
    assert footage.steadiest_start(np.full(17, 5.0), 3.0, 2.5) == 0.0
    assert footage.steadiest_start(np.zeros(0), 8.0, 3.0) == 0.5


def test_steady_span_keeps_an_even_video_whole():
    # A 10 s walk: every second changes about as much as the next.
    assert footage.steady_span(np.full(59, 24.0), 10.0) == (0.5, 9.0)
    assert footage.steady_span(np.zeros(0), 8.0) == (0.5, 7.0)


def test_steady_span_takes_a_shaking_end_off_but_never_the_middle():
    changes = np.full(59, 10.0)
    changes[0:12] = 60.0   # the first two seconds
    changes[30:36] = 60.0  # one second in the middle
    start, length = footage.steady_span(changes, 10.0)
    assert start == 2.5 and length == 7.0


def test_steady_span_leaves_three_seconds():
    changes = np.full(29, 10.0)
    changes[0:14] = 60.0
    start, length = footage.steady_span(changes, 5.0)
    assert length >= footage.MIN_KEPT_S


def test_cut_fills_the_canvas_without_sound(tmp_path):
    src = tmp_path / "wide.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=6",
         "-f", "lavfi", "-i", "sine=duration=6", "-shortest", "-c:v", "libx264", "-c:a", "aac", str(src)],
        check=True,
    )
    out, start = footage.render_footage_clip(
        "uid", 3.0, 540, 788, tmp_path, lambda _uid, _dest: src,
    )
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "csv=p=0", str(out)],
        capture_output=True, text=True, check=True,
    ).stdout.split()
    assert probe == ["video,540,788"]
    assert 0.5 <= start <= 2.5
    assert abs(footage.probe_duration(out) - 3.0) < 0.15
