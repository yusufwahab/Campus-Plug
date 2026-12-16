"""Sends bulk email campaigns a few at a time, so one big campaign never overruns the email provider's daily limit."""

import logging
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.email import bulk_email_ready, get_bulk_email
from app.bulk_email import render_campaign, sent_in_last_day, unsubscribe_url
from app.db import utcnow
from app.jobs.core import handler
from app.models.system import EmailCampaign, EmailRecipient, EmailSuppression
from app.settings_store import get_setting

logger = logging.getLogger("campusplug.campaigns")
GIVE_UP_AFTER = 5  # in a row: the provider is down or rejecting us, so wait for the next round instead of burning the list


@handler("email_campaigns", every=timedelta(minutes=5))
def send_campaigns(db: Session, payload: dict) -> None:
    if not bulk_email_ready():
        return
    room = min(int(get_setting(db, "bulk_email_batch_size")), int(get_setting(db, "bulk_email_daily_limit")) - sent_in_last_day(db))
    sender = get_bulk_email()
    suppressed = set(db.scalars(select(EmailSuppression.email)))
    for campaign in db.scalars(select(EmailCampaign).where(EmailCampaign.status == "sending").order_by(EmailCampaign.id)):
        failures = 0
        if room > 0:
            queued = db.scalars(
                select(EmailRecipient)
                .where(EmailRecipient.campaign_id == campaign.id, EmailRecipient.status == "queued")
                .order_by(EmailRecipient.id)
                .limit(room)
            ).all()
            for r in queued:
                if r.email in suppressed:
                    r.status = "skipped"
                    r.error = "Unsubscribed since the campaign was created"
                    db.commit()
                    continue
                msg = render_campaign(
                    campaign.subject, campaign.heading, campaign.body, campaign.cta_label, campaign.cta_url, name=r.name, email=r.email
                )
                ok = sender.send(
                    r.email,
                    msg.subject,
                    msg.text,
                    msg.html,
                    headers={"List-Unsubscribe": f"<{unsubscribe_url(r.email)}>"},
                )
                r.status, r.sent_at = ("sent", utcnow()) if ok else ("failed", None)
                r.error = "" if ok else "The email provider did not accept it"
                db.commit()  # saved one by one: a crash must never make the same person get the email twice
                room -= 1 if ok else 0
                failures = 0 if ok else failures + 1
                if failures >= GIVE_UP_AFTER:
                    logger.warning("campaign %s paused: %s failures in a row", campaign.id, failures)
                    break
        if failures < GIVE_UP_AFTER and (
            db.scalar(
                select(EmailRecipient.id).where(EmailRecipient.campaign_id == campaign.id, EmailRecipient.status == "queued").limit(1)
            )
            is None
        ):
            campaign.status, campaign.finished_at = "done", utcnow()
            db.commit()
