"""Look at every email we send, without signing up for anything.

    python scripts/preview_emails.py [--out DIR] [--images URL]
    python scripts/preview_emails.py --send you@example.com

The first writes each email as an HTML page and a text file. The second sends
them through the configured SMTP server, which is the only way to see what a real
inbox does with them. The papers are made up and the links lead nowhere useful:
their tokens are not real.
"""

from __future__ import annotations

import argparse
import uuid
from pathlib import Path

from academious.core.config import get_settings
from academious.emails import Email, confirm_email, reset_email
from academious.mail import mail_configured, send_mail
from academious.mixes.email import EmailPaper, build_email

# As long as a real one, because length is what breaks a layout.
TOKEN = "sample-not-a-real-link." + "mV3kT9qLw2" * 23

PAPERS = (
    ("How soil microbes respond to a decade of warmer winters", "Microbial ecology", "bioRxiv"),
    ("A shorter test for reading difficulties in bilingual children", "Education", None),
    ("Finding rare variants in small samples", "Outside your interests", "medRxiv"),
    ("What long-read sequencing adds to outbreak tracing", "Microbial ecology", "bioRxiv"),
    ("Sleep and memory in early adolescence", "Education", "PsyArXiv"),
    ("Mapping coastal erosion from phone photographs", "Outside your interests", "EarthArXiv"),
)


def samples() -> dict[str, Email]:
    papers = [
        # One id for each tile, so the preview shows all six.
        EmailPaper(uuid.UUID(int=(index << 96) + 1), name, why, source)
        for index, (name, why, source) in enumerate(PAPERS)
    ]
    nobody = uuid.UUID(int=0)
    return {
        "confirm": confirm_email(TOKEN, lasts=24 * 3600),
        "reset": reset_email(TOKEN, lasts=3600),
        "mix-3": build_email(nobody, nobody, papers[:3]),
        "mix-6": build_email(nobody, nobody, papers),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=Path("email-preview"))
    parser.add_argument("--images", help="Where the pictures are, if not on the website")
    parser.add_argument("--send", metavar="ADDRESS", help="Send them here instead")
    args = parser.parse_args()

    if args.send:
        if not mail_configured():
            parser.error("set ACADEMIOUS_SMTP_HOST and ACADEMIOUS_SMTP_FROM first")
        for name, email in samples().items():
            send_mail(args.send, f"[Test] {email.subject}", email.text, html=email.html)
            print("sent", name)
        return

    args.out.mkdir(parents=True, exist_ok=True)
    for name, email in samples().items():
        html = email.html
        if args.images:
            site = get_settings().frontend_url.rstrip("/")
            html = html.replace(f"{site}/email/", f"{args.images.rstrip('/')}/")
        (args.out / f"{name}.html").write_text(html, encoding="utf-8")
        (args.out / f"{name}.txt").write_text(
            f"Subject: {email.subject}\n\n{email.text}", encoding="utf-8"
        )
        print(args.out / f"{name}.html")


if __name__ == "__main__":
    main()
