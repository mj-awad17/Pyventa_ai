"""Database models and engine."""
from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any, Optional

from pydantic import NaiveDatetime
from sqlalchemy import JSON, Column, Text
from sqlalchemy.exc import OperationalError
from sqlmodel import Field, Session, SQLModel, create_engine

from .utils import settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True)
    password_hash: str
    created_at: NaiveDatetime = Field(default_factory=utcnow)


class Notebook(SQLModel, table=True):
    id: str = Field(primary_key=True)
    user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    guest_token: Optional[str] = Field(default=None)
    filename: str
    instructions: str
    datasets: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    status: str = Field(default="queued")  # queued | inspecting | generating | executing | repairing | completed | failed
    progress: str = Field(default="Waiting to start")
    error: Optional[str] = None
    storage_path: str
    # Finished notebook JSON. The filesystem is per-instance on Vercel, the database is not.
    content: Optional[str] = Field(default=None, sa_column=Column(Text))
    created_at: NaiveDatetime = Field(default_factory=utcnow)
    expires_at: Optional[NaiveDatetime] = None  # guests only


_connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(
    settings.DATABASE_URL, connect_args=_connect_args, pool_pre_ping=True, pool_recycle=300
)


def init_db() -> None:
    for attempt in range(3):
        try:
            SQLModel.metadata.create_all(engine)
            return
        except OperationalError:
            if attempt == 2:
                raise
            time.sleep(1)


def get_session():
    with Session(engine) as session:
        yield session
