"""An agent's Neighborhood Spotlight, as the render worker draws it (phase440).

Owner 2026-11-29 (`/demos/spotlight-screens-v6`, 「按这个做到app里」): the
agent's photo, name and brokerage ride on the video all the way through — the
watermark, burned into the pixels so it travels with a download — with a small
"percho" top-right; the last frame is the agent's card; and the narration can
be in the agent's own voice (「agent提供声音 我们帮他自动生成」), a Gemini
replicated voice made from the sample and consent the agent recorded.

An assembly is an agent's when `tour_assemblies.agent_film_id` is set; the
worker reads that Spotlight's options and the agent's card through
`load_agent` and hands the result to the three functions below. Percho's own
films never come here.
"""

from __future__ import annotations

import base64
import os
import subprocess
from pathlib import Path
from typing import Any, Callable

import requests

REPO_ROOT = Path(__file__).resolve().parents[2]
SERIF = REPO_ROOT / "apps/mobile/assets/fonts/DMSerifDisplay-Regular.ttf"

#: The only TTS model that speaks in a replicated voice (Gemini docs, 2026-11).
REPLICATED_TTS_MODEL = "gemini-3.8-flash-tts"


def load_agent(
    sb_get: Callable[[str, dict[str, str]], list[dict[str, Any]]], agent_film_id: str
) -> dict[str, Any] | None:
    """The Spotlight's options and its agent's card, or None."""
    films = sb_get(
        "agent_films",
        {
            "select": "id,show_name,narration,agents(name,brokerage,phone,headshot_url,voice_id)",
            "id": f"eq.{agent_film_id}",
            "limit": "1",
        },
    )
    if not films:
        return None
    film = films[0]
    agent = film.get("agents") or {}
    if not agent.get("name"):
        return None
    return {
        "name": agent["name"],
        "brokerage": agent.get("brokerage") or "",
        "phone": agent.get("phone") or "",
        "photo_url": agent.get("headshot_url"),
        "show_name": bool(film.get("show_name", True)),
        "voice_id": agent.get("voice_id") if film.get("narration") == "agent" else None,
    }


def fetch_avatar(url: str | None, dest: Path) -> Path | None:
    """The agent's photo on disk, or None (no photo, or it would not load)."""
    if not url:
        return None
    try:
        r = requests.get(url, timeout=30)
        r.raise_for_status()
        dest.write_bytes(r.content)
        return dest
    except Exception as exc:  # noqa: BLE001 — initials stand in
        print(f"[spotlight] avatar fetch failed: {exc}", flush=True)
        return None


def _fonts(size_sans: int, size_serif: int, sans_path: str | None):
    from PIL import ImageFont

    sans = ImageFont.truetype(sans_path, size_sans) if sans_path else ImageFont.load_default()
    serif = ImageFont.truetype(str(SERIF), size_serif) if SERIF.exists() else sans
    return sans, serif


def _initials(name: str) -> str:
    return "".join(w[0] for w in name.split() if w)[:2].upper()


def _round_avatar(avatar: Path | None, name: str, d: int, sans_path: str | None):
    """A d×d RGBA circle: the photo, or the initials on paper."""
    from PIL import Image, ImageDraw

    mask = Image.new("L", (d, d), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, d - 1, d - 1), fill=255)
    if avatar and avatar.exists():
        src = Image.open(avatar).convert("RGB")
        side = min(src.size)
        src = src.crop(((src.width - side) // 2, (src.height - side) // 2,
                        (src.width + side) // 2, (src.height + side) // 2)).resize((d, d))
        face = src.convert("RGBA")
    else:
        face = Image.new("RGBA", (d, d), (224, 233, 227, 255))
        sans, _ = _fonts(round(d * 0.38), 10, sans_path)
        ImageDraw.Draw(face).text((d / 2, d / 2), _initials(name), font=sans,
                                  fill=(14, 107, 87, 255), anchor="mm")
    out = Image.new("RGBA", (d, d), (0, 0, 0, 0))
    out.paste(face, (0, 0), mask)
    # A thin white ring so the circle reads on any frame.
    ImageDraw.Draw(out).ellipse((1, 1, d - 2, d - 2), outline=(255, 255, 255, 235),
                                width=max(2, d // 28))
    return out


def render_watermark(agent: dict[str, Any], avatar: Path | None, w: int, h: int,
                     dest: Path, sans_path: str | None) -> bool:
    """A transparent w×h PNG: the agent's pill bottom-left, "percho" top-right.

    Lower left, its foot at 79% of the height — not at the very bottom: the
    phone's feed card draws the community's name and its pill over the bottom
    fifth of the frame, and a pill there would sit under them. At 79% it is
    clear of the card's text and still low on the shared page and in a
    downloaded video.
    """
    from PIL import Image, ImageDraw

    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    d = round(w * 0.078)
    name_font, mark_font = _fonts(round(w * 0.030), round(w * 0.034), sans_path)
    sub_font, _ = _fonts(round(w * 0.024), 10, sans_path)
    name = agent["name"]
    sub = agent.get("brokerage") or ""
    pad = round(w * 0.012)
    text_w = max(draw.textlength(name, font=name_font), draw.textlength(sub, font=sub_font))
    pill_w = round(pad + d + pad * 1.4 + text_w + pad * 2.2)
    pill_h = d + pad * 2
    x0, y1 = round(w * 0.035), round(h * 0.79)
    y0 = y1 - pill_h
    draw.rounded_rectangle((x0, y0, x0 + pill_w, y1), radius=pill_h // 2, fill=(14, 13, 11, 120))
    img.alpha_composite(_round_avatar(avatar, name, d, sans_path), (x0 + pad, y0 + pad))
    tx = x0 + pad + d + round(pad * 1.4)
    if sub:
        draw.text((tx, y0 + pill_h / 2 - round(w * 0.004)), name, font=name_font,
                  fill=(255, 255, 255, 255), anchor="ls")
        draw.text((tx, y0 + pill_h / 2 + round(w * 0.004)), sub, font=sub_font,
                  fill=(255, 255, 255, 215), anchor="lt")
    else:
        draw.text((tx, y0 + pill_h / 2), name, font=name_font, fill=(255, 255, 255, 255), anchor="lm")
    draw.text((w - round(w * 0.04), round(h * 0.035)), "percho", font=mark_font,
              fill=(255, 255, 255, 200), anchor="ra")
    img.save(dest)
    return True


def render_agent_end_card(agent: dict[str, Any], community: str, avatar: Path | None,
                          hero: Path, w: int, h: int, dest: Path,
                          sans_path: str | None) -> bool:
    """The last three seconds of an agent's Spotlight: their card.

    The same ground as Percho's end card — the film's first frame, blurred and
    darkened — with the agent's photo large, their name, brokerage and phone,
    the community, and PERCHO small at the foot.
    """
    from PIL import Image, ImageDraw, ImageFilter

    if not hero.exists():
        return False
    src = Image.open(hero).convert("RGB")
    ratio = max(w / src.width, h / src.height)
    src = src.resize((round(src.width * ratio), round(src.height * ratio)))
    x, y = (src.width - w) // 2, (src.height - h) // 2
    img = src.crop((x, y, x + w, y + h)).filter(ImageFilter.GaussianBlur(round(w * 0.012)))
    img = Image.blend(img, Image.new("RGB", (w, h), (12, 14, 16)), 0.62).convert("RGBA")
    draw = ImageDraw.Draw(img)

    d = round(w * 0.30)
    img.alpha_composite(_round_avatar(avatar, agent["name"], d, sans_path),
                        (round((w - d) / 2), round(h * 0.25)))
    sans, serif = _fonts(round(w * 0.034), round(w * 0.075), sans_path)
    small, _ = _fonts(round(w * 0.028), 10, sans_path)
    y = h * 0.25 + d + h * 0.045
    draw.text((w / 2, y), agent["name"], font=serif, fill=(255, 255, 255, 255), anchor="mm")
    line = " · ".join(p for p in (agent.get("brokerage"), agent.get("phone")) if p)
    if line:
        draw.text((w / 2, y + h * 0.05), line, font=sans, fill=(255, 255, 255, 230), anchor="mm")
    draw.text((w / 2, y + h * 0.09), community, font=small, fill=(255, 255, 255, 200), anchor="mm")
    draw.text((w / 2, h * 0.905), "P E R C H O", font=small, fill=(255, 255, 255, 140), anchor="mm")
    img.convert("RGB").save(dest)
    return True


def tts_replicated(text: str, voice_id: str, out_wav: Path) -> bool:
    """One narration line in the agent's replicated voice.

    Gemini 3.8 Flash TTS via the Interactions API answers with a WAV (probed
    2026-11-29: `steps[].content[]` of type "audio", mime "audio/wav"); it is
    re-encoded to 24 kHz mono so it mixes like every other line. False on any
    failure — the line is dropped, as a failed house-voice line is.
    """
    try:
        r = requests.post(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"],
                     "content-type": "application/json"},
            json={
                "model": REPLICATED_TTS_MODEL,
                "input": [{"type": "user_input", "content": [{"type": "text", "text": text}]}],
                "response_format": {"type": "audio"},
                "generation_config": {"speech_config": [{"voice": voice_id}]},
            },
            timeout=120,
        )
        r.raise_for_status()
        data = next(
            c["data"]
            for step in r.json().get("steps") or []
            for c in step.get("content") or []
            if c.get("type") == "audio" and c.get("data")
        )
    except Exception as exc:  # noqa: BLE001 — a missing line beats a failed film
        print(f"[spotlight] replicated tts failed: {exc}", flush=True)
        return False
    raw = out_wav.with_suffix(".src.wav")
    raw.write_bytes(base64.b64decode(data))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-ar", "24000", "-ac", "1", str(out_wav)],
                   check=True, capture_output=True, timeout=60)
    return out_wav.exists()


__all__ = [
    "REPLICATED_TTS_MODEL",
    "fetch_avatar",
    "load_agent",
    "render_agent_end_card",
    "render_watermark",
    "tts_replicated",
]
