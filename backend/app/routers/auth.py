from fastapi import APIRouter, Request

from app.deps import DB, CurrentUser
from app.ratelimit import login_limiter, register_limiter
from app.errors import AppError
from app.schemas.auth import AuthOut, LoginIn, MeOut, RegisterIn, UserOut
from app.security import create_token
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/register", response_model=AuthOut, status_code=201)
def register(body: RegisterIn, request: Request, db: DB):
    register_limiter.check(_ip(request))
    register_limiter.record(_ip(request))
    user = auth_service.register(db, body.name, body.email, body.password)
    return AuthOut(user=UserOut.model_validate(user), token=create_token(user.id, user.role))


@router.post("/login", response_model=AuthOut)
def login(body: LoginIn, request: Request, db: DB):
    ip = _ip(request)
    login_limiter.check(ip)
    try:
        user = auth_service.authenticate(db, body.email, body.password)
    except AppError:
        login_limiter.record(ip)  # only failures count
        raise
    return AuthOut(user=UserOut.model_validate(user), token=create_token(user.id, user.role))


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser):
    return MeOut(user=UserOut.model_validate(user))
