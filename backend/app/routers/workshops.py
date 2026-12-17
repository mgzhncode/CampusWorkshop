from fastapi import APIRouter, Response

from app.deps import DB, AdminUser, CurrentUser, PathId
from app.schemas.booking import BookResponse, RegistrationOut
from app.schemas.workshop import (
    ParticipantsResponse,
    WorkshopCreate,
    WorkshopListResponse,
    WorkshopResponse,
    WorkshopUpdate,
)
from app.services import registration_service, workshop_service

router = APIRouter(prefix="/workshops", tags=["workshops"])


@router.get("", response_model=WorkshopListResponse)
def list_workshops(db: DB, q: str | None = None, upcoming: bool = False, available: bool = False):
    return {"workshops": workshop_service.list_workshops(db, q, upcoming, available)}


@router.get("/{workshop_id}", response_model=WorkshopResponse)
def get_workshop(workshop_id: PathId, db: DB):
    return {"workshop": workshop_service.get_workshop(db, workshop_id)}


@router.post("", response_model=WorkshopResponse, status_code=201)
def create_workshop(body: WorkshopCreate, admin: AdminUser, db: DB):
    return {"workshop": workshop_service.create_workshop(db, body.model_dump(), admin)}


@router.put("/{workshop_id}", response_model=WorkshopResponse)
def update_workshop(workshop_id: PathId, body: WorkshopUpdate, admin: AdminUser, db: DB):
    changes = body.model_dump(exclude_unset=True)
    return {"workshop": workshop_service.update_workshop(db, workshop_id, changes)}


@router.delete("/{workshop_id}", status_code=204)
def delete_workshop(workshop_id: PathId, admin: AdminUser, db: DB):
    workshop_service.delete_workshop(db, workshop_id)
    return Response(status_code=204)


@router.get("/{workshop_id}/participants", response_model=ParticipantsResponse)
def participants(workshop_id: PathId, admin: AdminUser, db: DB):
    return {"participants": workshop_service.list_participants(db, workshop_id)}


@router.post("/{workshop_id}/book", response_model=BookResponse, status_code=201)
def book(workshop_id: PathId, user: CurrentUser, db: DB):
    reg = registration_service.book(db, user.id, workshop_id)
    return BookResponse(
        booking=RegistrationOut.model_validate(reg),
        workshop=workshop_service.get_workshop(db, workshop_id),
    )
