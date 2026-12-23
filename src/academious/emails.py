"""How every email we send looks, and the two an account needs.

Mail programs render tables and inline styles and little else, so that is what
this writes. The look follows the website: the same colours, type and tiles as
`web/src/styles/tokens.css`. Pictures and the typeface are files on the website's
own domain and carry no reader id, so opening an email tells us nothing about who
opened it. The email has to read well without them, because many programs hide
pictures until asked and most ignore the typeface.

    python scripts/preview_emails.py

writes all of them to disk with made-up contents.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from html import escape

from academious.core.config import get_settings

INK = "#1D1A2E"
MUTED = "#5D586F"
LINE = "#E6E4EF"
VIOLET = "#5A50C2"
FONT = "Figtree,'Segoe UI',Helvetica,Arial,sans-serif"

#: Account emails show all six tiles in one low band. A mix's cover is taller
#: and has one tile for each paper, so the two are never mistaken for each other.
BAND = tuple(range(6))


@dataclass(frozen=True, slots=True)
class Email:
    subject: str
    text: str
    html: str
    headers: dict[str, str] = field(default_factory=dict)


def confirm_email(token: str, *, lasts: int) -> Email:
    return _account_email(
        subject="Confirm your email for Academious",
        heading="Confirm your email",
        body="Once you do, your mix, saves and interests follow you to any device.",
        expiry=f"The link works for {_duration(lasts)}.",
        action="Confirm my email",
        url=f"{site_url()}/verify?token={token}",
        footer="Didn’t create an Academious account? You can ignore this email.",
    )


def reset_email(token: str, *, lasts: int) -> Email:
    return _account_email(
        subject="Reset your Academious password",
        heading="Choose a new password",
        body="We got a request to reset the password for your Academious account.",
        expiry=f"The link works once, for {_duration(lasts)}.",
        action="Choose a password",
        url=f"{site_url()}/account?reset_token={token}",
        footer="Didn’t ask for this? Ignore this email and your password stays the same.",
    )


def _account_email(
    *, subject: str, heading: str, body: str, expiry: str, action: str, url: str, footer: str
) -> Email:
    # The reader's name is left out on purpose. Anyone can sign up with someone
    # else's address, and a name they chose would arrive as our words.
    text = "\n".join([heading, "", f"{body} {expiry}", "", f"{action}: {url}", "", footer, ""])
    content = (
        row(cover(BAND, per_row=6))
        + row(title(heading), padding="28px 0 0")
        + row(paragraph(f"{body} {expiry}"), padding="12px 0 0")
        + row(button(action, url), padding="24px 0 0")
        + row(
            f'<p style="margin:0;font:400 14px/1.5 {FONT};color:{MUTED}">'
            "If the button doesn’t work, copy this link into your browser:</p>"
            f'<p style="margin:4px 0 0;font:400 13px/1.5 {FONT};word-break:break-all">'
            f'<a href="{escape(url)}" style="color:{VIOLET}">{escape(url)}</a></p>',
            padding="28px 0 0",
        )
    )
    return Email(
        subject=subject,
        text=text,
        html=page(heading, preview=f"{body} {expiry}", content=content, footer=escape(footer)),
    )


# --- the parts every email is made of ---------------------------------------------


def site_url() -> str:
    return get_settings().frontend_url.rstrip("/")


def tile_url(tile: int) -> str:
    return f"{site_url()}/email/tile-{tile + 1}.png"


def row(content: str, *, padding: str = "0") -> str:
    return f'<tr><td style="padding:{padding}">{content}</td></tr>'


def table(rows: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'style="border-collapse:collapse">{rows}</table>'
    )


def title(words: str) -> str:
    return (
        f'<h1 style="margin:0;font:700 30px/1.15 {FONT};letter-spacing:-0.03em;color:{INK}">'
        f"{escape(words)}</h1>"
    )


def paragraph(words: str) -> str:
    return f'<p style="margin:0;font:400 17px/1.5 {FONT};color:{INK}">{escape(words)}</p>'


def button(words: str, url: str) -> str:
    # Outlook ignores padding on a link, so there the cell supplies it.
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td bgcolor="{VIOLET}" style="border-radius:24px;mso-padding-alt:14px 26px">'
        f'<a href="{escape(url)}" style="display:inline-block;padding:14px 26px;'
        f"border-radius:24px;background:{VIOLET};color:#ffffff;font:600 16px/1.25 {FONT};"
        f'text-decoration:none">{escape(words)}</a></td></tr></table>'
    )


def cover(tiles: Sequence[int], *, per_row: int) -> str:
    """Tiles edge to edge, rounded only where the whole shape has a corner.

    Widths are in percent, so it shrinks with the message on a phone.
    """
    width = f"{100 / per_row:.2f}%"
    rows = [tiles[start : start + per_row] for start in range(0, len(tiles), per_row)]

    def filled(line: int, column: int) -> bool:
        return 0 <= line < len(rows) and 0 <= column < len(rows[line])

    def cell(line: int, column: int) -> str:
        if not filled(line, column):
            return f'<td width="{width}"></td>'
        corners = " ".join(
            "0" if filled(line + down, column) or filled(line, column + across) else "14px"
            for down, across in ((-1, -1), (-1, 1), (1, 1), (1, -1))
        )
        return (
            f'<td width="{width}" style="padding:0;font-size:0;line-height:0">'
            f'<img src="{tile_url(rows[line][column])}" width="{540 // per_row}" alt="" '
            f'style="display:block;width:100%;height:auto;border:0;border-radius:{corners}"></td>'
        )

    return table(
        "".join(
            f"<tr>{''.join(cell(line, column) for column in range(per_row))}</tr>"
            for line in range(len(rows))
        )
    )


def page(heading: str, *, preview: str, content: str, footer: str) -> str:
    """`content` is table rows and `footer` is HTML; both arrive escaped."""
    site = site_url()
    # Invisible padding after the preview, or the inbox fills the rest of the
    # line with whatever text comes next.
    padding = "&#847;&zwnj;&nbsp;" * 60
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="color-scheme" content="light">'
        '<meta name="supported-color-schemes" content="light">'
        f"<title>{escape(heading)}</title>"
        # Hidden from Outlook on Windows, which would show Times instead of
        # moving on to the next font in the list.
        "<!--[if !mso]><!--><style>@font-face{font-family:Figtree;font-weight:300 900;"
        f"src:url({site}/email/figtree.woff2) format('woff2')}}</style><!--<![endif]-->"
        '</head><body style="margin:0;padding:0;background:#ffffff">'
        '<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;'
        f'color:#ffffff;mso-hide:all">{escape(preview)}{padding}</div>'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'style="border-collapse:collapse"><tr><td align="center" style="padding:32px 20px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'style="border-collapse:collapse;max-width:540px;text-align:left">'
        '<tr><td style="padding:0 0 20px">'
        f'<a href="{site}" style="font:600 17px/24px {FONT};color:{INK};text-decoration:none">'
        f'<img src="{site}/email/mark.png" width="24" height="24" alt="" '
        'style="border:0;vertical-align:middle;margin-right:10px">'
        '<span style="vertical-align:middle">academious</span></a></td></tr>'
        f"{content}"
        '<tr><td style="padding:32px 0 0"><div style="'
        f"border-top:1px solid {LINE};padding:16px 0 0;font:400 14px/1.5 {FONT};"
        f'color:{MUTED}">{footer}</div></td></tr>'
        "</table></td></tr></table></body></html>"
    )


def _duration(seconds: int) -> str:
    hours = seconds // 3600
    return "one hour" if hours == 1 else f"{hours} hours"
