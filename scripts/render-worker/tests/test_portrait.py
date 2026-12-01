"""The talking portrait's track and overlay (phase475)."""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import footage  # noqa: E402
import portrait  # noqa: E402


def _tone(path: Path, seconds: float) -> Path:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"sine=duration={seconds}",
                    "-ar", "24000", "-ac", "1", str(path)], check=True)
    return path


def test_narration_track_is_as_long_as_the_film(tmp_path):
    a, b = _tone(tmp_path / "a.wav", 1.0), _tone(tmp_path / "b.wav", 1.5)
    out = portrait.narration_track([(a, 0.5), (b, 4.0)], 8.0, tmp_path / "track.wav")
    assert abs(footage.probe_duration(out) - 8.0) < 0.05


def test_overlay_draws_a_circle_top_right_until_the_end_card(tmp_path):
    film = tmp_path / "film.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0x204060:s=540x788:d=4:r=30",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", str(film)], check=True)
    face = tmp_path / "face.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=640x480:d=4:r=30",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", str(face)], check=True)
    out = portrait.overlay_portrait(film, face, 540, 788, 3.0, tmp_path / "out.mp4")
    assert abs(footage.probe_duration(out) - 4.0) < 0.15

    def px(t: float, x: int, y: int) -> tuple[int, int, int]:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", str(out), "-frames:v", "1",
                              "-vf", f"crop=2:2:{x - x % 2}:{y - y % 2}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                             capture_output=True, check=True).stdout
        return raw[0], raw[1], raw[2]

    d = round(540 * portrait.DIAMETER) // 2 * 2
    cx = 540 - round(540 * portrait.RIGHT) - d // 2
    cy = round(788 * portrait.TOP) + d // 2
    r, g, b = px(1.0, cx, cy)
    assert r > 180 and g < 90  # the face, red, in the circle
    r, g, b = px(1.0, cx - d // 2 + 1, cy - d // 2 + 1)
    assert b > r  # the square's corner is outside the circle: the film shows
    r, g, b = px(3.5, cx, cy)
    assert b > r  # gone before the end card



def test_the_phone_puts_the_agent_tag_where_the_circle_ends():
    # `CardCorner.PORTRAIT_FOOT` is this circle's foot as a share of the card
    # (the 1080 × 1576 film whole): the tag goes under it. A change to TOP or
    # DIAMETER here has to move that constant too.
    assert round(portrait.TOP + portrait.DIAMETER * 1080 / 1576, 4) == 0.3345
