"""Password hashing and JWT helpers. Authentication is always optional."""
from __future__ import annotations

import hashlib
import hmac
import os
from datetime import timedelta
from typing import Optional

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session

from . import crud
from .models import User, get_session, utcnow
from .utils import settings

_bearer = HTTPBearer(auto_error=False)
_ITER = 200_000


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITER)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), _ITER)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except Exception:  # noqa: BLE001
        return False


def _secret() -> str:
    if not settings.JWT_SECRET:
        raise HTTPException(503, "Accounts are not configured on this server yet (JWT_SECRET is missing).")
    return settings.JWT_SECRET


def create_token(user: User) -> str:
    payload = {"sub": str(user.id), "exp": utcnow() + timedelta(hours=settings.JWT_EXPIRE_HOURS)}
    return jwt.encode(payload, _secret(), algorithm="HS256")


def get_optional_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    session: Session = Depends(get_session),
) -> Optional[User]:
    """Returns the logged-in user, or None for guests."""
    if not creds:
        return None
    try:
        payload = jwt.decode(creds.credentials, _secret(), algorithms=["HS256"])
        return crud.get_user(session, int(payload["sub"]))
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001
        raise HTTPException(401, "Your session has expired. Please log in again.")


def require_user(user: Optional[User] = Depends(get_optional_user)) -> User:
    if not user:
        raise HTTPException(401, "Log in to continue.")
    return user
