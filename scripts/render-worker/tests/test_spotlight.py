"""The agent's watermark and end card (phase440) — drawn at the canvas size."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image  # noqa: E402

import spotlight  # noqa: E402

FONT = next(
    (f for f in ("/System/Library/Fonts/SFNS.ttf",
                 "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") if os.path.exists(f)),
    None,
)
AGENT = {"name": "Dana Cole", "brokerage": "Keller Williams", "phone": "(770) 555-0142",
         "show_name": True}


def test_watermark_is_transparent_canvas_with_the_pill_low_left(tmp_path):
    out = tmp_path / "wm.png"
    assert spotlight.render_watermark(AGENT, None, 1080, 1576, out, FONT)
    img = Image.open(out)
    assert img.size == (1080, 1576) and img.mode == "RGBA"
    assert img.getpixel((540, 788))[3] == 0          # the middle is clear
    assert img.getpixel((60, round(1576 * 0.75)))[3] > 0  # the pill is drawn


def test_end_card_needs_the_first_frame(tmp_path):
    out = tmp_path / "card.png"
    assert not spotlight.render_agent_end_card(AGENT, "St. Ives", None, tmp_path / "none.png",
                                               1080, 1576, out, FONT)
    hero = tmp_path / "hero.png"
    Image.new("RGB", (800, 1200), (120, 140, 90)).save(hero)
    assert spotlight.render_agent_end_card(AGENT, "St. Ives", None, hero, 1080, 1576, out, FONT)
    assert Image.open(out).size == (1080, 1576)


def test_load_agent_reads_options_and_voice_only_when_chosen():
    def sb_get(_table, _params):
        return [{"id": "f", "show_name": False, "narration": "percho",
                 "agents": {"name": "Dana", "brokerage": None, "phone": None,
                            "headshot_url": None, "voice_id": "voice_x"}}]
    a = spotlight.load_agent(sb_get, "f")
    assert a["show_name"] is False and a["voice_id"] is None
    assert spotlight.load_agent(lambda t, p: [], "f") is None
