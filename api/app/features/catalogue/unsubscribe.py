"""The link at the bottom of every campaign email. The signed token proves the address; no sign-in is needed."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select

from app.bulk_email import read_unsubscribe_token
from app.deps import DB
from app.models.identity import User
from app.models.system import EmailSuppression
from app.ratelimit import rate_limit

router = APIRouter(tags=["support"])


class UnsubscribeIn(BaseModel):
    token: str


def _mask(email: str) -> str:
    name, _, domain = email.partition("@")
    return f"{name[:2]}{'*' * max(len(name) - 2, 1)}@{domain}"


@router.get("/unsubscribe", dependencies=[Depends(rate_limit("unsubscribe", 30, 3600))])
def who(token: str) -> dict[str, str]:
    email = read_unsubscribe_token(token)
    if email is None:
        raise HTTPException(400, "This link is not valid any more.")
    return {"email": _mask(email)}


@router.post("/unsubscribe", status_code=204, dependencies=[Depends(rate_limit("unsubscribe", 30, 3600))])
def unsubscribe(body: UnsubscribeIn, db: DB) -> None:
    email = read_unsubscribe_token(body.token)
    if email is None:
        raise HTTPException(400, "This link is not valid any more.")
    if db.get(EmailSuppression, email) is None:
        db.add(EmailSuppression(email=email, reason="unsubscribed"))
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is not None:
        user.notify_optional = False  # also stops optional notification emails, which is what "unsubscribe" means to people
    db.commit()
