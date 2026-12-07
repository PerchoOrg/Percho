"""The body cut of a kept-sound re-cut is the body's own picture (phase762).

phase755 re-cut five films keeping their sound; each body copy was cut from the
whole film, whose end card fades in over the body's last 0.6 s, so the phone's
film ended on the community's name half drawn. Checked with real ffmpeg: the
body's last frame is the body's colour, not the card's, and the sound is there.
"""

import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "render-worker"))

import worker  # noqa: E402


def _clip(path: Path, seconds: float, colour: str, tone: int | None = None) -> Path:
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
           f"color=c={colour}:s={worker.TOUR_CANVAS_W}x{worker.TOUR_CANVAS_H}:r=30:d={seconds}"]
    if tone:
        cmd += ["-f", "lavfi", "-i", f"sine=frequency={tone}:duration={seconds}",
                "-c:a", "aac", "-shortest"]
    cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p", str(path)]
    subprocess.run(cmd, check=True, timeout=60)
    return path


def _last_frame_rgb(path: Path) -> tuple[int, int, int]:
    out = subprocess.run(
        ["ffmpeg", "-v", "error", "-sseof", "-0.05", "-i", str(path), "-frames:v", "1",
         "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, timeout=60, check=True,
    ).stdout
    return out[0], out[1], out[2]


def _seconds(path: Path) -> float:
    return float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, timeout=30,
    ).stdout)


def test_the_body_ends_on_its_own_picture_with_the_kept_sound(tmp_path):
    body = _clip(tmp_path / "body.mp4", 4.0, "black")
    card = tmp_path / "card.png"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
                    f"color=c=white:s={worker.TOUR_CANVAS_W}x{worker.TOUR_CANVAS_H}",
                    "-frames:v", "1", str(card)], check=True, timeout=60)
    whole_pic = worker.append_end_card(body, card, 4.0, tmp_path / "whole-picture.mp4")
    # The previous cut's sound laid on the whole picture, as kept_sound does.
    tone = _clip(tmp_path / "tone.mp4", _seconds(whole_pic), "red", tone=440)
    kept = tmp_path / "kept.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(whole_pic), "-i", str(tone),
                    "-map", "0:v", "-map", "1:a", "-c", "copy", str(kept)], check=True, timeout=60)

    out = worker.trim_with_fade(body, kept, 4.0, tmp_path / "out.mp4")

    assert max(_last_frame_rgb(out)) < 30  # the body's black, no card fading in
    assert abs(_seconds(out) - 4.0) < 0.1
    has_audio = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index",
         "-of", "csv=p=0", str(out)], capture_output=True, text=True, timeout=30,
    ).stdout.strip()
    assert has_audio
