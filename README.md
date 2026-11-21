# Pyventa.ai

Upload a dataset, describe the analysis in plain language, and get back an **executed Jupyter notebook** (code, explanations, tables, charts) that you can preview in the browser and download as `.ipynb`.

- **Guests** can upload, generate, preview and download with no account.
- **Registered users** also keep a notebook history (`/my-notebooks/`) and can save a guest notebook to their account.

## Quick start (Windows)

You need **Python 3.10+** and **Node 18+**.

```bat
:: 1. configuration
copy .env.example .env
:: edit .env -> set GROQ_API_KEY and a long random JWT_SECRET

:: 2. backend (terminal 1)
cd backend
start.bat

:: 3. frontend (terminal 2)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API docs: http://localhost:8000/docs

> **No `GROQ_API_KEY`?** The app still works: it uses a built-in, tested EDA / machine-learning template instead of the AI. With a key, Groq plans and writes the notebook, failed cells are sent back to the model for repair (up to 2 times), and the final "Findings and conclusions" is written from the real executed outputs.

### Single-server mode
`cd frontend && npm run build` — if `frontend/dist` exists, FastAPI serves it at http://localhost:8000.

## Project layout

```
backend/app/main.py      routes, ownership checks, guest/user handling
backend/app/models.py    User + Notebook tables (SQLModel; SQLite default, PostgreSQL via DATABASE_URL)
backend/app/auth.py      password hashing (PBKDF2) + JWT
backend/app/crud.py      DB helpers, guest expiry cleanup
backend/app/notebook.py  inspect -> generate (Groq / template) -> safety check -> execute -> repair -> save
backend/app/runner.py    the separate process that runs a notebook with nbclient
backend/app/utils.py     settings, upload validation, dataset inspection
frontend/src/            React + TypeScript + Tailwind (Vite)
tmp/guest_notebooks/     temporary guest storage (deleted after GUEST_RETENTION_HOURS)
storage/users/<id>/      registered users' notebooks (created at runtime)
```

## Routes

| Page | Route |
| --- | --- |
| Landing | `/` |
| Create notebook | `/create/` |
| Processing | `/notebook/{id}/processing/` |
| Preview | `/notebook/{id}/` |
| Login / Signup | `/login/` · `/signup/` |
| My notebooks | `/my-notebooks/` |

API (all under `/api`): `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `POST /notebooks`, `GET /notebooks`, `GET /notebooks/{id}`, `GET /notebooks/{id}/content`, `GET /notebooks/{id}/download`, `POST /notebooks/{id}/claim`, `DELETE /notebooks/{id}`.

## How the rules in the PRD are met

- **Uploads:** CSV / XLSX / XLS / JSON, max 5 files, 5 MB each; extension, size (streamed), file signature, and "can it be parsed as a table" are all checked on the server.
- **Isolation of data:** guest notebooks are protected by a random per-notebook secret (`X-Guest-Token`, stored only in the creating browser); registered notebooks require their owner's JWT. Both return 404 otherwise.
- **Banner:** every notebook starts with a div reading "This notebook was created with the help of Pyventa.ai", followed by the steps.
- **Safe execution:** generated code never runs in the web server process. It is (1) screened statically (no `os`/`sys`/`subprocess`/`socket`/network, no `eval`/`exec`, no shell magics, no file writes), then (2) run by `app/runner.py` in a **separate process** with a cleaned environment (API keys and DB URL are not passed), a wall-clock timeout (`EXEC_TIMEOUT_SECONDS`), per-cell timeout (`CELL_TIMEOUT_SECONDS`), and — on Linux/macOS — CPU, memory and file-size limits. Concurrency is capped by `MAX_CONCURRENT_JOBS`.
- **Retention:** guest notebooks expire after `GUEST_RETENTION_HOURS` (default 24) and are purged on startup and on each new request.

### Before going public
Process-level isolation is a good MVP baseline but **not a full sandbox**, and on Windows the memory/CPU limits are not applied. For public hosting run the backend (or just the runner) inside a locked-down container with no network access, a read-only filesystem apart from the work folder, and memory/CPU quotas. Also set a strong `JWT_SECRET`, use PostgreSQL, serve over HTTPS, and add rate limiting at your reverse proxy.

## Dataset note
Notebooks load datasets by file name, so keep the dataset file(s) in the same folder as the downloaded `.ipynb` when you re-run it locally.
