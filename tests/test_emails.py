"""The emails an account needs: what they say, where they lead, how they go out."""

from __future__ import annotations

import asyncio
import re
import uuid
from types import SimpleNamespace

import pytest

from academious import auth, mail
from academious.core.config import get_settings
from academious.emails import confirm_email, cover, reset_email


@pytest.fixture(autouse=True)
def site(monkeypatch):
    monkeypatch.setattr(get_settings(), "frontend_url", "https://example.org/")


@pytest.mark.parametrize(
    ("message", "url", "lasts"),
    [
        (lambda: confirm_email("a.b-c", lasts=86_400), "/verify?token=a.b-c", "24 hours"),
        (lambda: reset_email("a.b-c", lasts=3600), "/account?reset_token=a.b-c", "one hour"),
    ],
)
def test_both_versions_carry_the_link_and_how_long_it_lasts(message, url, lasts) -> None:
    email = message()
    link = f"https://example.org{url}"

    assert link in email.text and lasts in email.text
    # The button, and the address written out for when the button fails.
    assert email.html.count(f'href="{link}"') == 2
    assert f">{link}</a>" in email.html
    assert lasts in email.html


def test_nothing_loaded_by_an_email_carries_the_token() -> None:
    html = confirm_email("secret-token", lasts=3600).html
    loaded = re.findall(r'src="([^"]+)"', html) + re.findall(r"url\(([^)]+)\)", html)

    assert len(loaded) == 8  # The mark, six tiles and the typeface.
    assert all(address.startswith("https://example.org/email/") for address in loaded)
    assert not any("secret-token" in address for address in loaded)


@pytest.mark.parametrize(
    ("count", "corners"),
    [
        (3, ["14px 0 0 14px", "0 0 0 0", "0 14px 14px 0"]),
        (4, ["14px 0 0 0", "0 0 0 0", "0 14px 14px 0", "0 0 14px 14px"]),
        (6, ["14px 0 0 0", "0 0 0 0", "0 14px 0 0", "0 0 0 14px", "0 0 0 0", "0 0 14px 0"]),
    ],
)
def test_a_cover_is_rounded_only_at_its_own_corners(count, corners) -> None:
    html = cover(range(count), per_row=3)
    assert re.findall(r"border-radius:([^\"]+)\"", html) == corners


@pytest.mark.parametrize(
    ("configured", "sent"),
    [
        ("hello@example.org", "Academious <hello@example.org>"),
        ("Someone <hello@example.org>", "Someone <hello@example.org>"),
    ],
)
def test_the_sender_has_a_name(monkeypatch, configured, sent) -> None:
    messages = []

    class Server:
        def __init__(self, *_, **__): ...
        def __enter__(self):
            return self

        def __exit__(self, *_): ...
        def starttls(self): ...
        def login(self, *_): ...
        def send_message(self, message):
            messages.append(message)

    monkeypatch.setattr(get_settings(), "smtp_from", configured)
    monkeypatch.setattr(mail.smtplib, "SMTP", Server)
    mail.send_mail("reader@example.net", "Subject", "Text", html="<p>Text</p>")

    assert messages[0]["From"] == sent
    assert [part.get_content_type() for part in messages[0].iter_parts()] == [
        "text/plain",
        "text/html",
    ]


@pytest.mark.parametrize("configured", [True, False])
def test_an_account_sends_the_designed_emails(monkeypatch, configured) -> None:
    sent = []
    monkeypatch.setattr(auth, "mail_configured", lambda: configured)
    monkeypatch.setattr(auth, "send_mail", lambda *args, **more: sent.append((*args, more)))
    manager = auth.UserManager(None)  # type: ignore[arg-type]
    user = SimpleNamespace(id=uuid.uuid4(), email="reader@example.net", display_name="Buy now")

    asyncio.run(manager.on_after_request_verify(user, "one"))
    asyncio.run(manager.on_after_forgot_password(user, "two"))

    if not configured:
        assert sent == []
        return
    assert [message[0] for message in sent] == ["reader@example.net"] * 2
    assert "24 hours" in sent[0][2] and "token=one" in sent[0][3]["html"]
    assert "one hour" in sent[1][2] and "reset_token=two" in sent[1][3]["html"]
    # A name is chosen by whoever signed up, who may not own the address.
    assert not any("Buy now" in message[2] + message[3]["html"] for message in sent)
