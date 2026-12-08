"""A take that stops mid-word is caught (phase810).

Echelon's last line, voiced in the film's one request, ended on "…Ace Hardware
and Pub": the model had stopped before the last word, and the line played cut
off. `_ends_cut` reads the last 60 ms of a take.
"""

import math
import sys
import wave
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "render-worker"))

import worker  # noqa: E402


def _take(path: Path, seconds: float, tone_until: float) -> Path:
    rate = 24000
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frames = bytearray()
        for i in range(int(rate * seconds)):
            t = i / rate
            v = int(8000 * math.sin(2 * math.pi * 220 * t)) if t < tone_until else 0
            frames += int(v).to_bytes(2, "little", signed=True)
        w.writeframes(bytes(frames))
    return path


def test_a_take_that_ends_while_speaking_is_cut(tmp_path):
    assert worker._ends_cut(_take(tmp_path / "cut.wav", 1.0, 1.0))


def test_a_take_that_ends_in_quiet_is_whole(tmp_path):
    assert not worker._ends_cut(_take(tmp_path / "whole.wav", 1.0, 0.8))


def test_an_unreadable_take_is_not_called_cut(tmp_path):
    bad = tmp_path / "bad.wav"
    bad.write_bytes(b"not a wav")
    assert not worker._ends_cut(bad)
