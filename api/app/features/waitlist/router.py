"""Pre-launch waitlist: a public sign-up (called by the web app's server action) and the Admin list."""

from fastapi import APIRouter, Query
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.deps import DB, AdminUser
from app.features.auth.schemas import normalise_phone
from app.models.system import WaitlistEntry

router = APIRouter(tags=["waitlist"])


class WaitlistIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    phone: str | None = None
    source: str | None = Field(default=None, max_length=60)
    website: str = ""  # honeypot: real people never see this field, so anything in it means a bot

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Enter your name")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v and v.strip() else None

    @field_validator("source")
    @classmethod
    def _source(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return v or None


class WaitlistOut(BaseModel):
    ok: bool = True


@router.post("/waitlist", response_model=WaitlistOut, status_code=201)
def join(body: WaitlistIn, db: DB) -> WaitlistOut:
    # A bot gets the same answer as a person, and nothing is saved.
    if body.website.strip():
        return WaitlistOut()
    # Someone already on the list gets the same success message: no error, and no way to learn who has signed up.
    if db.scalar(select(WaitlistEntry.id).where(WaitlistEntry.email == body.email)) is None:
        db.add(WaitlistEntry(name=body.name, email=body.email, phone=body.phone, source=body.source))
        try:
            db.commit()
        except IntegrityError:  # two requests with the same email at the same moment
            db.rollback()
    return WaitlistOut()


class WaitlistRow(BaseModel):
    id: str
    name: str
    email: str
    phone: str | None
    source: str | None
    created_at: str


class WaitlistPage(BaseModel):
    total: int
    items: list[WaitlistRow]


@router.get("/admin/waitlist", response_model=WaitlistPage)
def waitlist(admin: AdminUser, db: DB, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)) -> WaitlistPage:
    total = db.scalar(select(func.count()).select_from(WaitlistEntry)) or 0
    rows = db.scalars(select(WaitlistEntry).order_by(WaitlistEntry.created_at.desc()).offset((page - 1) * page_size).limit(page_size))
    return WaitlistPage(
        total=total,
        items=[
            WaitlistRow(id=str(r.id), name=r.name, email=r.email, phone=r.phone, source=r.source, created_at=r.created_at.isoformat())
            for r in rows
        ],
    )
