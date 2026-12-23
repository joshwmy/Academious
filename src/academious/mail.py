"""Sending one message over the configured SMTP server."""

from __future__ import annotations

import smtplib
from collections.abc import Mapping
from email.message import EmailMessage
from email.utils import formataddr, parseaddr

from academious.core.config import get_settings


def mail_configured() -> bool:
    settings = get_settings()
    return bool(settings.smtp_host and settings.smtp_from)


def _sender(configured: str) -> str:
    """A bare address shows up in an inbox as `hello`, so give it our name."""
    name, address = parseaddr(configured)
    return formataddr((name or "Academious", address))


def send_mail(
    recipient: str,
    subject: str,
    text: str,
    *,
    html: str | None = None,
    headers: Mapping[str, str] | None = None,
) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["From"] = _sender(settings.smtp_from)
    message["To"] = recipient
    message["Subject"] = subject
    for name, value in (headers or {}).items():
        message[name] = value
    message.set_content(text)
    if html is not None:
        message.add_alternative(html, subtype="html")
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as client:
        if settings.smtp_starttls:
            client.starttls()
        if settings.smtp_username:
            client.login(settings.smtp_username, settings.smtp_password)
        client.send_message(message)
