from datetime import datetime, timezone
from typing import Annotated

from pydantic import BaseModel, Field, StrictInt, StringConstraints, field_validator, model_validator

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


def _aware(v: datetime) -> datetime:
    """Naive datetimes are interpreted as UTC; everything is stored timezone-aware."""
    return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v


class WorkshopCreate(BaseModel):
    title: Title
    description: str = Field(default="", max_length=2000)
    location: str = Field(default="", max_length=200)
    starts_at: datetime
    ends_at: datetime
    capacity: StrictInt = Field(ge=1, le=10000)

    _tz = field_validator("starts_at", "ends_at")(_aware)

    @model_validator(mode="after")
    def _order(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class WorkshopUpdate(BaseModel):
    """Partial update: only the fields that were sent are changed."""

    title: Title | None = None
    description: str | None = Field(default=None, max_length=2000)
    location: str | None = Field(default=None, max_length=200)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    capacity: StrictInt | None = Field(default=None, ge=1, le=10000)

    @field_validator("starts_at", "ends_at")
    @classmethod
    def _tz(cls, v):
        return _aware(v) if v is not None else v

    @model_validator(mode="after")
    def _checks(self):
        for name in self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class WorkshopOut(BaseModel):
    id: int
    title: str
    description: str
    location: str
    starts_at: datetime
    ends_at: datetime
    capacity: int
    created_by: int | None
    created_at: datetime
    booked: int
    available: int
    is_full: bool


class WorkshopResponse(BaseModel):
    workshop: WorkshopOut


class WorkshopListResponse(BaseModel):
    workshops: list[WorkshopOut]


class ParticipantOut(BaseModel):
    booking_id: int
    user_id: int
    name: str
    email: str
    booked_at: datetime


class ParticipantsResponse(BaseModel):
    participants: list[ParticipantOut]
