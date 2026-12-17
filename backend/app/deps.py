from typing import Annotated

import jwt
from fastapi import Depends, Path
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import AppError
from app.models import User
from app.security import decode_token

bearer = HTTPBearer(auto_error=False)

DB = Annotated[Session, Depends(get_db)]
PathId = Annotated[int, Path(ge=1)]


def get_current_user(
    db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> User:
    if creds is None:
        raise AppError(401, "Authentication required")
    try:
        user_id = decode_token(creds.credentials)
    except (jwt.PyJWTError, ValueError):
        raise AppError(401, "Invalid or expired token")
    user = db.get(User, user_id)
    if user is None:
        raise AppError(401, "User no longer exists")
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    # Role comes from the database row, never from the token or the request body.
    if user.role != "admin":
        raise AppError(403, "Admin only")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(require_admin)]
