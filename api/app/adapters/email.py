"""Email adapter. LocalEmail is a clearly labelled TEST implementation: it sends nothing."""

import logging
from typing import Protocol

import httpx

from app.config import get_settings

logger = logging.getLogger("campusplug.email")


class EmailSender(Protocol):
    def send(
        self,
        to: str,
        subject: str,
        body: str,
        html: str | None = None,
        reply_to: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> bool: ...


class LocalEmail:
    """TEST ADAPTER. Keeps messages in memory; never contacts a real mailbox."""

    outbox: list[tuple[str, str, str]] = []
    html_outbox: list[str] = []

    def send(
        self,
        to: str,
        subject: str,
        body: str,
        html: str | None = None,
        reply_to: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> bool:
        self.outbox.append((to, subject, body))
        self.html_outbox.append(html or "")
        logger.info("local-email queued (not sent)")
        return True


class BrevoEmail:
    """Real email through Brevo's transactional API (https://developers.brevo.com). Needs BREVO_API_KEY and a verified sender.

    Mock-tested only: it has never sent a real message (docs/OWNER_ACTIONS.md).
    """

    URL = "https://api.brevo.com/v3/smtp/email"

    def __init__(self, api_key: str, sender_email: str, sender_name: str, reply_to: str | None = None) -> None:
        self.api_key, self.sender_email, self.sender_name, self.reply_to = api_key, sender_email, sender_name, reply_to

    def send(
        self,
        to: str,
        subject: str,
        body: str,
        html: str | None = None,
        reply_to: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> bool:
        """True when Brevo accepted the message. Callers that do not care (sign-in codes) simply ignore the answer."""
        payload: dict = {
            "sender": {"email": self.sender_email, "name": self.sender_name},
            "to": [{"email": to}],
            "subject": subject,
            "textContent": body,
        }
        if html:
            payload["htmlContent"] = html
        if headers:
            payload["headers"] = headers
        if reply_to or self.reply_to:
            # Mail comes from a no-reply address; a reply reaches the support inbox, or the person named in reply_to.
            payload["replyTo"] = {"email": reply_to or self.reply_to}
        try:
            res = httpx.post(self.URL, json=payload, headers={"api-key": self.api_key, "accept": "application/json"}, timeout=10.0)
        except httpx.HTTPError:
            logger.error("brevo email failed: network error")
            return False
        if res.status_code >= 300:
            # Never log the recipient or body (they can contain reset links); status and Brevo's error code are enough.
            logger.error("brevo email failed: status=%s code=%s", res.status_code, _code(res))
            return False
        return True


def _code(res: httpx.Response) -> str:
    try:
        return str(res.json().get("code", ""))
    except ValueError:
        return ""


def get_email() -> EmailSender:
    s = get_settings()
    if s.email_provider == "brevo" and s.brevo_api_key and s.email_from:
        return BrevoEmail(s.brevo_api_key, s.email_from, s.email_from_name, reply_to=s.support_email or None)
    return LocalEmail()


def get_bulk_email() -> EmailSender:
    """The sender for announcements and invitations: its own address, so a spam complaint never touches sign-in mail."""
    s = get_settings()
    if s.email_provider == "brevo" and s.brevo_api_key and s.bulk_email_from:
        return BrevoEmail(s.brevo_api_key, s.bulk_email_from, s.bulk_email_from_name, reply_to=s.support_email or None)
    return LocalEmail()


def bulk_email_ready() -> bool:
    """False in production until BULK_EMAIL_FROM is set; local development always works (nothing is really sent)."""
    s = get_settings()
    return s.email_provider != "brevo" or bool(s.brevo_api_key and s.bulk_email_from)
