"""Database helpers."""
from __future__ import annotations

import shutil
from pathlib import Path
from typing import Optional

from sqlmodel import Session, select

from .models import Notebook, User, utcnow


def get_user(session: Session, user_id: int) -> Optional[User]:
    return session.get(User, user_id)


def get_user_by_email(session: Session, email: str) -> Optional[User]:
    return session.exec(select(User).where(User.email == email.lower())).first()


def create_user(session: Session, email: str, password_hash: str) -> User:
    user = User(email=email.lower(), password_hash=password_hash)
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def create_notebook(session: Session, nb: Notebook) -> Notebook:
    session.add(nb)
    session.commit()
    session.refresh(nb)
    return nb


def get_notebook(session: Session, notebook_id: str) -> Optional[Notebook]:
    return session.get(Notebook, notebook_id)


def list_user_notebooks(session: Session, user_id: int) -> list[Notebook]:
    stmt = select(Notebook).where(Notebook.user_id == user_id).order_by(Notebook.created_at.desc())  # type: ignore[attr-defined]
    return list(session.exec(stmt).all())


def update_notebook(session: Session, notebook_id: str, **fields) -> None:
    nb = session.get(Notebook, notebook_id)
    if not nb:
        return
    for key, value in fields.items():
        setattr(nb, key, value)
    session.add(nb)
    session.commit()


def delete_expired_guest_notebooks(session: Session) -> int:
    stmt = select(Notebook).where(Notebook.user_id.is_(None), Notebook.expires_at < utcnow())  # type: ignore[union-attr]
    expired = list(session.exec(stmt).all())
    for nb in expired:
        shutil.rmtree(Path(nb.storage_path), ignore_errors=True)
        session.delete(nb)
    session.commit()
    return len(expired)
