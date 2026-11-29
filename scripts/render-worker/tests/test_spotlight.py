"""The agent's end card (phase440) — drawn at the canvas size."""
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


def test_end_card_needs_the_first_frame(tmp_path):
    out = tmp_path / "card.png"
    assert not spotlight.render_agent_end_card(AGENT, "St. Ives", None, tmp_path / "none.png",
                                               1080, 1576, out, FONT)
    hero = tmp_path / "hero.png"
    Image.new("RGB", (800, 1200), (120, 140, 90)).save(hero)
    assert spotlight.render_agent_end_card(AGENT, "St. Ives", None, hero, 1080, 1576, out, FONT)
    assert Image.open(out).size == (1080, 1576)


def test_load_agent_reads_options_and_the_voice():
    def sb_get(_table, _params):
        return [{"id": "f", "show_name": False, "narration": "percho",
                 "agents": {"name": "Dana", "brokerage": None, "phone": None,
                            "headshot_url": None, "voice_id": "voice_x"}}]
    a = spotlight.load_agent(sb_get, "f")
    assert a["show_name"] is False and a["voice_id"] == "voice_x" and a["narration"] == "percho"
    assert spotlight.load_agent(lambda t, p: [], "f") is None


def test_voice_for_follows_the_cut_then_the_setting():
    agent = {"voice_id": "voice_x", "narration": "percho"}
    assert spotlight.voice_for(agent, "agent") == "voice_x"
    assert spotlight.voice_for(agent, "percho") is None
    assert spotlight.voice_for(agent, None) is None  # an old cut: the setting
    assert spotlight.voice_for({**agent, "narration": "agent"}, None) == "voice_x"
    assert spotlight.voice_for({"voice_id": None, "narration": "agent"}, "agent") is None
    assert spotlight.voice_for(None, "agent") is None
