"""Settings, upload validation and dataset inspection helpers."""
from __future__ import annotations

import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from fastapi import HTTPException, UploadFile

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
load_dotenv(ROOT / "backend" / ".env")

# Vercel sets VERCEL=1 on every deployment. Its functions only have a writable /tmp, requests are
# capped at 4.5 MB and work stops when the response is sent, so limits and storage adapt here.
SERVERLESS = bool(os.environ.get("VERCEL"))
RUNTIME_DIR = Path(tempfile.gettempdir()) / "pyventa" if SERVERLESS else ROOT
DEV_JWT_SECRET = "dev-only-secret-change-me-at-least-32-bytes"


def _int(name: str, default: int | str) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return int(default)


def _database_url() -> str:
    url = os.getenv("DATABASE_URL") or f"sqlite:///{(RUNTIME_DIR / 'pyventa.db').as_posix()}"
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    # SQLAlchemy 2.1+ defaults bare postgresql:// URLs to psycopg 3; this project ships psycopg2.
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


class Settings:
    SERVERLESS: bool = SERVERLESS
    DATABASE_URL: str = _database_url()
    # On Vercel a missing JWT_SECRET disables accounts instead of falling back to a public default.
    JWT_SECRET: str = os.getenv("JWT_SECRET") or ("" if SERVERLESS else DEV_JWT_SECRET)
    JWT_EXPIRE_HOURS: int = _int("JWT_EXPIRE_HOURS", 168)

    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    OPENAI_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    MAX_FILES: int = _int("MAX_FILES", 5)
    MAX_FILE_BYTES: int = _int("MAX_FILE_MB", 2 if SERVERLESS else 5) * 1024 * 1024
    MAX_UPLOAD_BYTES: int = _int("MAX_UPLOAD_MB", 4 if SERVERLESS else 25) * 1024 * 1024
    MAX_INSTRUCTION_CHARS: int = 4000
    GUEST_RETENTION_HOURS: int = _int("GUEST_RETENTION_HOURS", 24)

    EXEC_TIMEOUT: int = _int("EXEC_TIMEOUT_SECONDS", 150 if SERVERLESS else 240)
    CELL_TIMEOUT: int = _int("CELL_TIMEOUT_SECONDS", 60 if SERVERLESS else 90)
    MAX_CONCURRENT_JOBS: int = _int("MAX_CONCURRENT_JOBS", 2)
    MAX_REPAIR_ATTEMPTS: int = _int("MAX_REPAIR_ATTEMPTS", 1 if SERVERLESS else 2)

    CORS_ORIGINS: list[str] = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
    ]

    GUEST_DIR: Path = RUNTIME_DIR / "tmp" / "guest_notebooks"
    USER_DIR: Path = RUNTIME_DIR / "storage" / "users"
    FRONTEND_DIST: Path = ROOT / "frontend" / "dist"


settings = Settings()
settings.GUEST_DIR.mkdir(parents=True, exist_ok=True)
settings.USER_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXT = {".csv", ".xlsx", ".xls", ".json"}
XLSX_MAGIC = b"PK\x03\x04"
XLS_MAGIC = bytes.fromhex("D0CF11E0A1B11AE1")


# --------------------------------------------------------------------------- uploads
def safe_filename(name: str, taken: set[str]) -> str:
    base = Path(name or "dataset").name
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._") or "dataset"
    stem, ext = os.path.splitext(base)
    candidate, i = base, 1
    while candidate.lower() in taken or candidate.startswith("_run_") or candidate.startswith("notebook_"):
        i += 1
        candidate = f"{stem}_{i}{ext}"
    taken.add(candidate.lower())
    return candidate


def _sniff(ext: str, head: bytes, whole: bytes, filename: str) -> None:
    if ext == ".xlsx" and not head.startswith(XLSX_MAGIC):
        raise HTTPException(400, f"'{filename}' is not a valid .xlsx file.")
    if ext == ".xls" and not head.startswith(XLS_MAGIC):
        raise HTTPException(400, f"'{filename}' is not a valid .xls file.")
    if ext == ".json":
        try:
            json.loads(whole.decode("utf-8-sig"))
        except Exception:
            raise HTTPException(400, f"'{filename}' is not valid JSON.")
    if ext == ".csv" and b"\x00" in head:
        raise HTTPException(400, f"'{filename}' does not look like a text CSV file.")


async def save_uploads(files: list[UploadFile], dest: Path) -> list[dict[str, Any]]:
    """Validate and store uploaded datasets. Raises HTTPException on any problem."""
    if not files or all(not f.filename for f in files):
        raise HTTPException(400, "Upload at least one dataset.")
    if len(files) > settings.MAX_FILES:
        raise HTTPException(400, f"You can upload at most {settings.MAX_FILES} files per request.")

    dest.mkdir(parents=True, exist_ok=True)
    saved: list[dict[str, Any]] = []
    taken: set[str] = set()
    limit_mb = settings.MAX_FILE_BYTES // (1024 * 1024)
    upload_limit_mb = settings.MAX_UPLOAD_BYTES // (1024 * 1024)
    total = 0

    for f in files:
        ext = Path(f.filename or "").suffix.lower()
        if ext not in ALLOWED_EXT:
            raise HTTPException(400, f"'{f.filename}': unsupported type. Use CSV, XLSX, XLS or JSON.")
        chunks, size = [], 0
        while True:
            chunk = await f.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > settings.MAX_FILE_BYTES:
                raise HTTPException(413, f"'{f.filename}' is larger than {limit_mb} MB.")
            if total + size > settings.MAX_UPLOAD_BYTES:
                raise HTTPException(413, f"All files together must stay under {upload_limit_mb} MB.")
            chunks.append(chunk)
        total += size
        data = b"".join(chunks)
        if size == 0:
            raise HTTPException(400, f"'{f.filename}' is empty.")
        _sniff(ext, data[:16], data, f.filename or "file")

        name = safe_filename(f.filename or "dataset" + ext, taken)
        path = dest / name
        path.write_bytes(data)
        try:
            df, _ = load_dataset(path)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(400, f"'{f.filename}' could not be read as a table: {str(exc)[:160]}")
        if df.empty or df.shape[1] == 0:
            raise HTTPException(400, f"'{f.filename}' contains no rows or columns.")
        saved.append({"name": name, "size": size})
    return saved


# --------------------------------------------------------------------------- loading
def load_dataset(path: Path) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Load a dataset. Returns (DataFrame, spec) where spec feeds `loader_snippet`."""
    ext = path.suffix.lower()
    spec: dict[str, Any] = {"ext": ext}
    if ext == ".csv":
        df = pd.read_csv(path, encoding_errors="replace")
        if df.shape[1] == 1:
            for sep in (";", "\t", "|"):
                if sep in str(df.columns[0]):
                    df = pd.read_csv(path, sep=sep, encoding_errors="replace")
                    spec["sep"] = sep
                    break
    elif ext in (".xlsx", ".xls"):
        df = pd.read_excel(path)
    elif ext == ".json":
        with open(path, encoding="utf-8-sig") as fh:
            raw = json.load(fh)
        if isinstance(raw, dict) and len(raw) == 1 and isinstance(next(iter(raw.values())), list):
            raw = next(iter(raw.values()))
        df = pd.json_normalize(raw) if isinstance(raw, list) else pd.json_normalize([raw])
    else:
        raise ValueError("Unsupported file type")
    return df, spec


def loader_snippet(filename: str, var: str, spec: dict[str, Any]) -> str:
    ext = spec["ext"]
    if ext == ".csv":
        sep = ""
        if spec.get("sep") == "\t":
            sep = ', sep="\\t"'
        elif spec.get("sep"):
            sep = f', sep="{spec["sep"]}"'
        return f'{var} = pd.read_csv("{filename}"{sep}, encoding_errors="replace")'
    if ext in (".xlsx", ".xls"):
        return f'{var} = pd.read_excel("{filename}")'
    return (
        "import json\n\n"
        f'with open("{filename}", encoding="utf-8-sig") as f:\n    _raw = json.load(f)\n'
        "if isinstance(_raw, dict) and len(_raw) == 1 and isinstance(next(iter(_raw.values())), list):\n"
        "    _raw = next(iter(_raw.values()))\n"
        f"{var} = pd.json_normalize(_raw) if isinstance(_raw, list) else pd.json_normalize([_raw])"
    )


# --------------------------------------------------------------------------- inspection
def inspect_dataset(path: Path, var: str = "df") -> dict[str, Any]:
    df, spec = load_dataset(path)
    n_rows, n_cols = df.shape
    columns = []
    for c in list(df.columns)[:80]:
        s = df[c]
        columns.append(
            {
                "name": str(c),
                "dtype": str(s.dtype),
                "missing": int(s.isna().sum()),
                "unique": int(s.nunique(dropna=True)),
                "sample": [str(v)[:40] for v in s.dropna().head(3).tolist()],
            }
        )

    issues: list[str] = []
    dups = int(df.duplicated().sum()) if n_rows else 0
    if dups:
        issues.append(f"{dups} duplicate rows")
    for col in columns:
        pct = col["missing"] / max(n_rows, 1)
        if pct >= 0.3:
            issues.append(f"column '{col['name']}' is {pct:.0%} missing")
        if col["unique"] <= 1 and n_rows > 1:
            issues.append(f"column '{col['name']}' is constant")
        if col["dtype"] == "object" and col["unique"] == n_rows and n_rows > 20:
            issues.append(f"column '{col['name']}' looks like an identifier (all values unique)")
        if col["dtype"] == "object":
            conv = pd.to_numeric(df[col["name"]], errors="coerce")
            if conv.notna().mean() > 0.9 and df[col["name"]].notna().any():
                issues.append(f"column '{col['name']}' stores numbers as text")

    numeric = df.select_dtypes(include=[np.number])
    stats = {}
    if not numeric.empty:
        stats = json.loads(numeric.iloc[:, :12].describe().round(3).to_json())

    return {
        "file": path.name,
        "var": var,
        "loader": loader_snippet(path.name, var, spec),
        "rows": int(n_rows),
        "cols": int(n_cols),
        "columns": columns,
        "duplicates": dups,
        "missing_total": int(df.isna().sum().sum()),
        "numeric_stats": stats,
        "issues": issues[:15],
    }
