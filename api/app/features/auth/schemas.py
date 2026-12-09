import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def normalise_phone(raw: str) -> str:
    digits = re.sub(r"[^\d+]", "", raw)
    if digits.startswith("+234") and len(digits) == 14:
        return digits
    if digits.startswith("234") and len(digits) == 13:
        return "+" + digits
    if digits.startswith("0") and len(digits) == 11:
        return "+234" + digits[1:]
    raise ValueError("Enter a valid Nigerian phone number")


class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str | None = None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None


class CodeStartIn(BaseModel):
    """Quick account: an emailed code instead of a password. Name is only used when the email is new."""

    email: EmailStr
    full_name: str | None = Field(default=None, max_length=120)
    phone: str | None = None

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        if v and len(v) < 2:
            raise ValueError("Enter your name")
        return v or None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalise_phone(v) if v else None


class CodeVerifyIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class SummaryOut(BaseModel):
    active_orders: int
    unread_messages: int
    unread_notifications: int


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class MfaVerifyIn(BaseModel):
    mfa_token: str
    code: str = Field(min_length=6, max_length=6)


class MfaResendIn(BaseModel):
    mfa_token: str


class EmailCodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class TokenOut(BaseModel):
    token: str | None = None
    mfa_required: bool = False
    mfa_enrolled: bool = False  # kept for older clients; the second step is always an emailed code now
    mfa_token: str | None = None
    dev_code: str | None = None  # TEST ONLY: the emailed admin code, when EXPOSE_DEV_CODES is on outside production


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    full_name: str
    phone: str | None
    email_verified: bool
    role: str
    status: str
    campus_id: int | None
    location_id: int | None
    faculty_id: int | None = None
    stay_type: str | None = None
    location_other: str = ""
    faculty_other: str = ""
    department_id: int | None = None
    department_other: str = ""
    interests: list[str]
    onboarded: bool
    mfa_enabled: bool
    notify_optional: bool
    has_password: bool = True
    permissions: list[str] = []


class ProfileIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    notify_optional: bool | None = None


class OnboardingIn(BaseModel):
    campus_id: int
    stay_type: Literal["hostel", "off_campus"] | None = None  # in a hostel, or not
    location_id: int | None = None  # the hall (hostel) or the neighbourhood (off campus), when it is in the list
    location_other: str = Field(default="", max_length=120)  # typed when the hall or neighbourhood is not in the list
    faculty_id: int | None = None
    faculty_other: str = Field(default="", max_length=120)  # typed when the faculty is not in the list
    department_id: int | None = None  # optional: a department of the chosen (listed) faculty
    department_other: str = Field(default="", max_length=120)  # optional: typed when the department is not in the list
    interests: list[str] = Field(default_factory=list, max_length=8)


class PasswordChangeIn(BaseModel):
    current_password: str = ""  # empty for quick accounts that never set a password
    new_password: str = Field(min_length=8, max_length=128)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)
