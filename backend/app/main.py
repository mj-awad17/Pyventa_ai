"""FastAPI entry point: `uvicorn app.main:app --reload`."""
from __future__ import annotations

import asyncio
import json
import re
import secrets
import shutil
import uuid
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
from typing import Optional

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlmodel import Session

from . import crud
from .auth import create_token, get_optional_user, hash_password, require_user, verify_password
from .models import Notebook, User, engine, get_session, init_db, utcnow
from .notebook import run_generation
from .utils import save_uploads, settings

DEFAULT_INSTRUCTIONS = (
    "Follow the master data science notebook instructions and perform the most appropriate "
    "comprehensive analysis for the uploaded dataset(s)."
)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with Session(engine) as s:
        crud.delete_expired_guest_notebooks(s)
    yield


app = FastAPI(title="Pyventa.ai API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ------------------------------------------------------------------ helpers
class Credentials(BaseModel):
    email: str
    password: str


def public(nb: Notebook) -> dict:
    return {
        "id": nb.id,
        "filename": nb.filename,
        "status": nb.status,
        "progress": nb.progress,
        "error": nb.error,
        "instructions": nb.instructions,
        "datasets": nb.datasets,
        "created_at": nb.created_at.isoformat() + "Z",
        "is_guest": nb.user_id is None,
        "expires_at": nb.expires_at.isoformat() + "Z" if nb.expires_at else None,
    }


def get_owned_notebook(
    notebook_id: str,
    session: Session = Depends(get_session),
    user: Optional[User] = Depends(get_optional_user),
    x_guest_token: Optional[str] = Header(default=None),
) -> Notebook:
    """Ownership check: registered notebooks need their owner; guest notebooks need their secret token."""
    nb = crud.get_notebook(session, notebook_id)
    allowed = False
    if nb:
        if nb.user_id is not None:
            allowed = bool(user and user.id == nb.user_id)
        else:
            allowed = bool(nb.guest_token and x_guest_token and secrets.compare_digest(nb.guest_token, x_guest_token))
            if allowed and nb.expires_at and nb.expires_at < utcnow():
                allowed = False
    if not nb or not allowed:
        raise HTTPException(404, "Notebook not found or no longer available.")
    return nb


# ------------------------------------------------------------------ system
@app.get("/api/health")
def health():
    return {
        "ok": True,
        "ai": bool(settings.OPENAI_API_KEY),
        "limits": {
            "max_files": settings.MAX_FILES,
            "max_file_mb": settings.MAX_FILE_BYTES // (1024 * 1024),
            "max_upload_mb": settings.MAX_UPLOAD_BYTES // (1024 * 1024),
        },
    }


# ------------------------------------------------------------------ auth
def _check_credentials(c: Credentials) -> str:
    email = c.email.strip().lower()
    if not EMAIL_RE.match(email) or len(email) > 254:
        raise HTTPException(400, "Enter a valid email address.")
    if len(c.password) < 8 or len(c.password) > 128:
        raise HTTPException(400, "Password must be 8–128 characters.")
    return email


@app.post("/api/auth/signup", status_code=201)
def signup(c: Credentials, session: Session = Depends(get_session)):
    email = _check_credentials(c)
    if crud.get_user_by_email(session, email):
        raise HTTPException(409, "An account with this email already exists.")
    user = crud.create_user(session, email, hash_password(c.password))
    return {"token": create_token(user), "user": {"id": user.id, "email": user.email}}


@app.post("/api/auth/login")
def login(c: Credentials, session: Session = Depends(get_session)):
    user = crud.get_user_by_email(session, c.email.strip().lower())
    if not user or not verify_password(c.password, user.password_hash):
        raise HTTPException(401, "Incorrect email or password.")
    return {"token": create_token(user), "user": {"id": user.id, "email": user.email}}


@app.get("/api/auth/me")
def me(user: User = Depends(require_user)):
    return {"id": user.id, "email": user.email}


# ------------------------------------------------------------------ notebooks
@app.post("/api/notebooks", status_code=202)
async def create_notebook(
    background: BackgroundTasks,
    files: list[UploadFile] = File(...),
    instructions: str = Form(""),
    user: Optional[User] = Depends(get_optional_user),
    session: Session = Depends(get_session),
):
    instructions = instructions.strip() or DEFAULT_INSTRUCTIONS
    if len(instructions) > settings.MAX_INSTRUCTION_CHARS:
        raise HTTPException(400, f"Instructions are limited to {settings.MAX_INSTRUCTION_CHARS} characters.")

    crud.delete_expired_guest_notebooks(session)
    nb_id = uuid.uuid4().hex[:16]
    guest_token = None if user else secrets.token_urlsafe(24)
    base = settings.USER_DIR / str(user.id) if user else settings.GUEST_DIR
    workdir = base / nb_id

    try:
        datasets = await save_uploads(files, workdir)
    except Exception:
        shutil.rmtree(workdir, ignore_errors=True)
        raise

    nb = Notebook(
        id=nb_id,
        user_id=user.id if user else None,
        guest_token=guest_token,
        filename=f"notebook_{nb_id}.ipynb",
        instructions=instructions,
        datasets=datasets,
        storage_path=str(workdir),
        expires_at=None if user else utcnow() + timedelta(hours=settings.GUEST_RETENTION_HOURS),
    )
    crud.create_notebook(session, nb)
    if settings.SERVERLESS:
        # Vercel freezes the function once the response is sent, so background tasks would never
        # finish. Generate the notebook inside the request instead (the post is allowed 300s).
        await asyncio.to_thread(run_generation, nb_id)
        session.expire_all()
        done = crud.get_notebook(session, nb_id)
        return {"id": nb_id, "status": done.status if done else nb.status, "guest_token": guest_token}
    background.add_task(run_generation, nb_id)
    return {"id": nb_id, "status": nb.status, "guest_token": guest_token}


@app.get("/api/notebooks")
def my_notebooks(user: User = Depends(require_user), session: Session = Depends(get_session)):
    return [public(n) for n in crud.list_user_notebooks(session, user.id)]  # type: ignore[arg-type]


@app.get("/api/notebooks/{notebook_id}")
def notebook_status(nb: Notebook = Depends(get_owned_notebook)):
    return public(nb)


@app.get("/api/notebooks/{notebook_id}/content")
def notebook_content(nb: Notebook = Depends(get_owned_notebook)):
    if nb.status != "completed":
        raise HTTPException(409, "This notebook is not ready yet.")
    if nb.content:
        return json.loads(nb.content)
    path = Path(nb.storage_path) / nb.filename
    if not path.exists():
        raise HTTPException(409, "This notebook is not ready yet.")
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/api/notebooks/{notebook_id}/download")
def notebook_download(nb: Notebook = Depends(get_owned_notebook)):
    if nb.status != "completed":
        raise HTTPException(409, "This notebook is not ready yet.")
    if nb.content:
        return Response(
            content=nb.content,
            media_type="application/x-ipynb+json",
            headers={"Content-Disposition": f'attachment; filename="{nb.filename}"'},
        )
    path = Path(nb.storage_path) / nb.filename
    if not path.exists():
        raise HTTPException(409, "This notebook is not ready yet.")
    return FileResponse(path, filename=nb.filename, media_type="application/x-ipynb+json")


@app.post("/api/notebooks/{notebook_id}/claim")
def claim_notebook(
    nb: Notebook = Depends(get_owned_notebook),
    user: User = Depends(require_user),
    session: Session = Depends(get_session),
):
    """Move a guest notebook into the signed-in user's account (the optional 'save it' invitation)."""
    if nb.user_id is not None:
        return public(nb)
    crud.update_notebook(session, nb.id, user_id=user.id, guest_token=None, expires_at=None)
    return public(crud.get_notebook(session, nb.id))  # type: ignore[arg-type]


@app.delete("/api/notebooks/{notebook_id}", status_code=204)
def delete_notebook(nb: Notebook = Depends(get_owned_notebook), session: Session = Depends(get_session)):
    shutil.rmtree(nb.storage_path, ignore_errors=True)
    session.delete(nb)
    session.commit()


# ------------------------------------------------------------------ optional: serve the built frontend
if settings.SERVERLESS and hasattr(app, "frontend"):
    # Vercel promotes this project-root directory to its CDN at build time and serves index.html
    # for extension-less navigation paths; the API routes above keep priority.
    app.frontend("/", directory="frontend/dist", fallback="index.html")
elif (settings.FRONTEND_DIST / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=settings.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        candidate = settings.FRONTEND_DIST / path
        if path and candidate.is_file() and settings.FRONTEND_DIST in candidate.resolve().parents:
            return FileResponse(candidate)
        return FileResponse(settings.FRONTEND_DIST / "index.html")
