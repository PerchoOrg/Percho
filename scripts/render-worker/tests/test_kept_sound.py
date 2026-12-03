"""A picture-only re-cut keeps the previous cut's sound (phase613).

Owner 2026-12-03: 「对用旧的音轨就好」. Checked with real ffmpeg: a new picture
of the same length gets the old film's audio stream bit for bit, and a picture
of another length gets nothing — the assembly then voices its own.
"""

import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "scripts" / "render-worker"))

from kept_sound import fits, keep_sound  # noqa: E402


def _film(path: Path, seconds: float, tone: int | None, colour: str) -> Path:
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
           f"color=c={colour}:s=108x158:r=30:d={seconds}"]
    if tone:
        cmd += ["-f", "lavfi", "-i", f"sine=frequency={tone}:duration={seconds}"]
    cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p"]
    if tone:
        cmd += ["-c:a", "aac", "-shortest"]
    subprocess.run(cmd + [str(path)], check=True, timeout=60)
    return path


def _audio_md5(path: Path) -> str:
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0",
                          "-c", "copy", "-f", "md5", "-"], capture_output=True, text=True, timeout=60)
    return out.stdout.strip()


def test_lengths_within_a_few_frames_fit():
    assert fits(76.50, 76.53)
    assert fits(76.50, 76.30)
    assert not fits(76.50, 74.90)  # a shot was removed
    assert not fits(0.0, 76.5)


def test_the_new_picture_takes_the_old_sound_untouched(tmp_path):
    old = _film(tmp_path / "old.mp4", 4.0, 440, "red")
    new = _film(tmp_path / "new.mp4", 4.0, None, "blue")
    out = keep_sound("uid", new, tmp_path, lambda _uid, dest: old.rename(dest))
    assert out is not None
    assert _audio_md5(out) == _audio_md5(tmp_path / "previous-cut.mp4")
    # ...and the picture is the new one: no audio went in with it.
    assert _audio_md5(new) == ""


def test_a_cut_of_another_length_keeps_nothing(tmp_path):
    old = _film(tmp_path / "old.mp4", 4.0, 440, "red")
    new = _film(tmp_path / "new.mp4", 2.5, None, "blue")
    assert keep_sound("uid", new, tmp_path, lambda _uid, dest: old.rename(dest)) is None


def test_a_download_that_fails_keeps_nothing(tmp_path):
    new = _film(tmp_path / "new.mp4", 2.0, None, "blue")

    def gone(_uid, _dest):
        raise RuntimeError("404")

    assert keep_sound("uid", new, tmp_path, gone) is None


def test_an_old_cut_with_no_sound_keeps_nothing(tmp_path):
    old = _film(tmp_path / "old.mp4", 2.0, None, "red")
    new = _film(tmp_path / "new.mp4", 2.0, None, "blue")
    assert keep_sound("uid", new, tmp_path, lambda _uid, dest: old.rename(dest)) is None
