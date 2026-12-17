from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.schemas.workshop import WorkshopOut


class RegistrationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    workshop_id: int
    status: str
    created_at: datetime
    cancelled_at: datetime | None


class BookResponse(BaseModel):
    booking: RegistrationOut
    workshop: WorkshopOut


class MyBookingOut(BaseModel):
    id: int
    status: str
    created_at: datetime
    cancelled_at: datetime | None
    workshop_id: int
    title: str
    location: str
    starts_at: datetime
    ends_at: datetime


class MyBookingsResponse(BaseModel):
    bookings: list[MyBookingOut]


class CancelResponse(BaseModel):
    booking: MyBookingOut


class AdminBookingOut(BaseModel):
    id: int
    status: str
    created_at: datetime
    workshop_id: int
    title: str
    user_id: int
    name: str
    email: str


class AdminBookingsResponse(BaseModel):
    bookings: list[AdminBookingOut]


BookingStatus = Literal["confirmed", "cancelled"]
