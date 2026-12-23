"""The one email a reader can ask for: your new mix is ready.

Written as tables with inline styles because that is what mail programs render.
The tiles are images on the website's own domain and carry no reader id, so
opening the email tells us nothing about who opened it.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from html import escape
from urllib.parse import quote

import jwt
from fastapi_users.jwt import decode_jwt, generate_jwt

from academious.core.config import get_settings
from academious.mixes.tiles import tiles_for

UNSUBSCRIBE_AUDIENCE = "academious:mix-email"

_NUMBERS = ("no", "one", "two", "three", "four", "five", "six")

INK = "#1D1A2E"
MUTED = "#5D586F"
LINE = "#E6E4EF"
VIOLET = "#5A50C2"
FONT = "Figtree,'Segoe UI',Helvetica,Arial,sans-serif"


@dataclass(frozen=True, slots=True)
class EmailPaper:
    paper_id: uuid.UUID
    title: str
    why: str
    source: str | None = None


@dataclass(frozen=True, slots=True)
class MixEmail:
    subject: str
    text: str
    html: str
    headers: dict[str, str]


def count_words(count: int) -> str:
    """`Three papers`, in words up to six because a mix is never longer."""
    number = _NUMBERS[count] if count < len(_NUMBERS) else str(count)
    return f"{number} {'paper' if count == 1 else 'papers'}"


def unsubscribe_token(user_id: uuid.UUID) -> str:
    """Signed, and good for as long as the email is: old mail must still work."""
    return generate_jwt(
        {"sub": str(user_id), "aud": UNSUBSCRIBE_AUDIENCE}, get_settings().auth_secret
    )


def read_unsubscribe_token(token: str) -> uuid.UUID | None:
    try:
        payload = decode_jwt(token, get_settings().auth_secret, [UNSUBSCRIBE_AUDIENCE])
        return uuid.UUID(str(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def build_email(user_id: uuid.UUID, mix_id: uuid.UUID, papers: Sequence[EmailPaper]) -> MixEmail:
    settings = get_settings()
    site = settings.frontend_url.rstrip("/")
    token = quote(unsubscribe_token(user_id))
    read_url = f"{site}/mixes/{mix_id}/read"
    stop_url = f"{site}/emails/stop?token={token}"
    words = count_words(len(papers))
    adjective = words.split(" ", 1)[0].capitalize()
    noun = words.split(" ", 1)[1]
    subject = f"Your new mix: {words}"
    heading = f"{adjective} new {noun} for you"

    lines = [heading, ""]
    for paper in papers:
        lines += [paper.title, _detail(paper), ""]
    lines += [
        f"Start reading: {read_url}",
        "",
        "You asked for an email when a mix is ready.",
        f"Stop these emails: {stop_url}",
    ]

    headers: dict[str, str] = {}
    if settings.public_api_url:
        one_click = f"{settings.public_api_url.rstrip('/')}/mix-email/stop?token={token}"
        headers = {
            "List-Unsubscribe": f"<{one_click}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
    return MixEmail(
        subject=subject,
        text="\n".join(lines) + "\n",
        html=_html(heading, papers, site=site, read_url=read_url, stop_url=stop_url),
        headers=headers,
    )


def _detail(paper: EmailPaper) -> str:
    return f"{paper.why}. {paper.source}" if paper.source else paper.why


def _html(
    heading: str, papers: Sequence[EmailPaper], *, site: str, read_url: str, stop_url: str
) -> str:
    tiles = tiles_for([paper.paper_id for paper in papers])
    # Three tiles to a row, as on the site. Widths in percent, so the cover
    # shrinks with the message on a phone.
    rows = [tiles[start : start + 3] for start in range(0, len(tiles), 3)]
    cover = "".join(
        "<tr>"
        + "".join(
            f'<td width="33.33%" style="padding:0;font-size:0;line-height:0">'
            f'<img src="{site}/email/tile-{tile + 1}.png" width="180" alt="" '
            f'style="display:block;width:100%;height:auto;border:0"></td>'
            for tile in row
        )
        + "".join('<td width="33.33%"></td>' for _ in range(3 - len(row)))
        + "</tr>"
        for row in rows
    )
    items = "".join(
        f'<tr><td width="72" style="padding:16px 0;border-top:1px solid {LINE};'
        f'vertical-align:top"><img src="{site}/email/tile-{tile + 1}.png" width="56" '
        f'height="56" alt="" style="display:block;border:0;border-radius:8px"></td>'
        f'<td style="padding:16px 0;border-top:1px solid {LINE};vertical-align:top">'
        f'<p style="margin:0;font:600 17px/1.35 {FONT};color:{INK}">{escape(paper.title)}</p>'
        f'<p style="margin:4px 0 0;font:400 14px/1.5 {FONT};color:{MUTED}">'
        f"{escape(_detail(paper))}</p></td></tr>"
        for paper, tile in zip(papers, tiles, strict=True)
    )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{escape(heading)}</title></head>"
        '<body style="margin:0;padding:0;background:#ffffff">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="border-collapse:collapse"><tr><td align="center" style="padding:32px 20px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="border-collapse:collapse;max-width:540px;text-align:left">'
        f'<tr><td style="padding:0 0 20px;font:600 16px/1 {FONT};color:{INK}">'
        f'<a href="{site}" style="color:{INK};text-decoration:none">academious</a></td></tr>'
        '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="border-collapse:collapse">{cover}</table></td></tr>'
        f'<tr><td style="padding:24px 0 20px"><h1 style="margin:0;font:700 32px/1.1 {FONT};'
        f'letter-spacing:-0.03em;color:{INK}">{escape(heading)}</h1></td></tr>'
        '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="border-collapse:collapse">{items}</table></td></tr>'
        f'<tr><td style="padding:12px 0 28px"><a href="{escape(read_url)}" '
        f'style="display:inline-block;padding:14px 26px;border-radius:24px;background:{VIOLET};'
        f'color:#ffffff;font:600 16px/1.25 {FONT};text-decoration:none">Start reading</a></td></tr>'
        f'<tr><td style="border-top:1px solid {LINE};padding:16px 0 0;'
        f'font:400 14px/1.5 {FONT};color:{MUTED}">You asked for an email when a mix is ready. '
        f'<a href="{escape(stop_url)}" style="color:{VIOLET}">Stop these emails</a></td></tr>'
        "</table></td></tr></table></body></html>"
    )
