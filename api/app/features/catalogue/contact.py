from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field

from app.adapters.email import get_email
from app.config import get_settings
from app.deps import DB
from app.models.system import ContactMessage
from app.ratelimit import rate_limit

router = APIRouter(tags=["support"])

TOPIC_LABEL = {"order": "An order", "payment": "A payment", "account": "My account", "report": "Report someone", "other": "Something else"}


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    topic: Literal["order", "payment", "account", "report", "other"]
    message: str = Field(min_length=10, max_length=3000)


@router.post("/contact", status_code=201, dependencies=[Depends(rate_limit("contact", 5, 3600))])
def contact(body: ContactIn, db: DB) -> dict[str, str]:
    email = body.email.lower()
    db.add(ContactMessage(name=body.name, email=email, topic=body.topic, message=body.message))
    db.commit()
    # Kept in the database as a record, and sent to the support inbox, where Reply goes straight to the person.
    support = get_settings().support_email
    if support:
        topic = TOPIC_LABEL[body.topic]
        text = "\n".join(
            [
                f"From: {body.name} <{email}>",
                f"Topic: {topic}",
                "",
                body.message,
                "",
                f"Reply to this email to answer {body.name} directly.",
            ]
        )
        get_email().send(support, f"Contact form: {topic} from {body.name}", text, reply_to=email)
    return {"status": "received"}
