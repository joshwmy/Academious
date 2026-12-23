"""The one email a reader can ask for: your new mix is ready.

The layout is shared with every other email (`academious.emails`).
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
from academious.emails import (
    FONT,
    INK,
    LINE,
    MUTED,
    VIOLET,
    Email,
    button,
    cover,
    page,
    row,
    site_url,
    table,
    tile_url,
    title,
)
from academious.mixes.tiles import tiles_for

UNSUBSCRIBE_AUDIENCE = "academious:mix-email"

_NUMBERS = ("no", "one", "two", "three", "four", "five", "six")


@dataclass(frozen=True, slots=True)
class EmailPaper:
    paper_id: uuid.UUID
    title: str
    why: str
    source: str | None = None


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


def build_email(user_id: uuid.UUID, mix_id: uuid.UUID, papers: Sequence[EmailPaper]) -> Email:
    settings = get_settings()
    site = site_url()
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
    return Email(
        subject=subject,
        text="\n".join(lines) + "\n",
        html=_html(heading, papers, read_url=read_url, stop_url=stop_url),
        headers=headers,
    )


def _detail(paper: EmailPaper) -> str:
    return f"{paper.why}. {paper.source}" if paper.source else paper.why


def _html(heading: str, papers: Sequence[EmailPaper], *, read_url: str, stop_url: str) -> str:
    tiles = tiles_for([paper.paper_id for paper in papers])
    cell = f"padding:16px 0;border-top:1px solid {LINE};vertical-align:top"
    items = "".join(
        f'<tr><td width="72" style="{cell}"><img src="{tile_url(tile)}" width="56" height="56" '
        'alt="" style="display:block;border:0;border-radius:8px"></td>'
        f'<td style="{cell}">'
        f'<p style="margin:0;font:600 17px/1.35 {FONT};color:{INK}">{escape(paper.title)}</p>'
        f'<p style="margin:4px 0 0;font:400 14px/1.5 {FONT};color:{MUTED}">'
        f"{escape(_detail(paper))}</p></td></tr>"
        for paper, tile in zip(papers, tiles, strict=True)
    )
    return page(
        heading,
        preview=papers[0].title if papers else heading,
        content=row(cover(tiles, per_row=3))
        + row(title(heading), padding="28px 0 20px")
        + row(table(items))
        + row(button("Start reading", read_url), padding="12px 0 0"),
        footer="You asked for an email when a mix is ready. "
        f'<a href="{escape(stop_url)}" style="color:{VIOLET};white-space:nowrap">'
        "Stop these emails</a>",
    )
