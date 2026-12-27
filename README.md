# Pyventa.ai

<p align="center">
  <strong>Turn datasets into clear, executable data-science notebooks.</strong>
</p>

<p align="center">
  Upload your data, describe the analysis you need, and generate an executed Jupyter notebook
  with explanations, tables, visualizations, and—when appropriate—machine-learning analysis.
</p>

<p align="center">
  <a href="#quick-start"><strong>Get started</strong></a> ·
  <a href="#how-to-use"><strong>How to use</strong></a> ·
  <a href="http://localhost:8000/docs"><strong>API docs</strong></a>
</p>

<p align="center">
  <a href="https://www.python.org/"><img alt="Python 3.10+" src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white"></a>
  <a href="https://fastapi.tiangolo.com/"><img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white"></a>
  <a href="https://react.dev/"><img alt="React" src="https://img.shields.io/badge/UI-React-20232A?logo=react&logoColor=61DAFB"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://jupyter.org/"><img alt="Jupyter Notebook" src="https://img.shields.io/badge/Output-Jupyter%20Notebook-F37626?logo=jupyter&logoColor=white"></a>
</p>

## What it does

Pyventa.ai analyzes uploaded datasets and creates notebooks that are tailored to the data and the user's request. If no analysis request is supplied, it performs dataset-led analysis rather than assuming a target or business objective.

- Use the app as a guest to create, preview, and download notebooks without signing in.
- Create an account to save notebooks and revisit them from your history.
- Upload CSV, Excel (`.xlsx` or `.xls`), and JSON files.
- Choose Beginner, Intermediate, or Expert explanations.
- Add an optional OpenAI API key for AI-assisted planning and notebook generation. The app has a built-in generation path when no key is configured.

## Quick start

### Requirements

- Windows
- Python 3.10 or later
- Node.js 18 or later (npm is included with Node.js)

### 1. Configure the backend

From the project root, create a `.env` file. The backend reads configuration from either the project root or `backend` directory.

```dotenv
# Optional: without this, the built-in notebook generation path is used.
OPENAI_API_KEY=

# Replace this development value with a unique, long random secret.
JWT_SECRET=replace-with-a-long-random-secret
```

Keep `.env` private and never commit API keys or production secrets.

### 2. Start the backend

Open a terminal in the project root:

```powershell
cd backend
.\start.bat
```

The script creates `backend\.venv` if needed, installs `backend\requirements.txt`, and starts FastAPI with reload enabled. The API is available at [http://localhost:8000](http://localhost:8000), with interactive API documentation at [http://localhost:8000/docs](http://localhost:8000/docs).

### 3. Start the frontend

Open a second terminal in the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite development server forwards `/api` requests to the backend at `http://127.0.0.1:8000`.

## How to use

1. Select **Create notebook** on the home page.
2. Upload one or more supported dataset files.
3. Enter a specific question or analysis request if you have one. Leave it blank for an automatic, dataset-led analysis.
4. Choose the explanation level: **Beginner**, **Intermediate**, or **Expert**.
5. Start generation and follow the processing page.
6. Review the notebook in the browser, then download the `.ipynb` file.
7. Optionally sign up or log in to save notebooks and view your history.

Uploads are limited by default to **5 files per request** and **5 MB per file**. These limits can be changed with `MAX_FILES` and `MAX_FILE_MB`.

### Re-running a downloaded notebook

Generated notebooks refer to datasets by filename. Keep the uploaded dataset file(s) in the same folder as the downloaded notebook before running it locally in Jupyter.

## Configuration

Set optional values in the root `.env` or `backend\.env` file. Defaults are suitable for local development; change secrets and infrastructure settings before deployment.

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | Empty | Enables OpenAI-assisted notebook planning and generation when set. Keep this key in the backend `.env`, never in the frontend. |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model used for notebook generation. |
| `JWT_SECRET` | Development-only value | Secret used to sign authentication tokens. Set a strong, unique value outside local development. |
| `JWT_EXPIRE_HOURS` | `168` | Authentication token lifetime in hours. |
| `DATABASE_URL` | SQLite database at the project root | SQLModel database connection URL. PostgreSQL is supported. |
| `MAX_FILES` | `5` | Maximum number of uploaded files per request. |
| `MAX_FILE_MB` | `5` | Maximum size of each uploaded file in megabytes. |
| `GUEST_RETENTION_HOURS` | `24` | Guest notebook retention period. |
| `EXEC_TIMEOUT_SECONDS` | `240` | Maximum notebook execution time. |
| `CELL_TIMEOUT_SECONDS` | `90` | Maximum execution time per notebook cell. |
| `MAX_CONCURRENT_JOBS` | `2` | Maximum concurrent notebook-generation jobs. |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins. |

## Project structure

```text
Pyventa_ai/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app, routes, auth and notebook endpoints
│   │   ├── auth.py          # Password hashing and JWT authentication
│   │   ├── models.py        # User and notebook database models
│   │   ├── crud.py          # Database operations and guest cleanup
│   │   ├── notebook.py      # Dataset analysis, generation, execution and repair
│   │   ├── runner.py        # Separate notebook execution process
│   │   └── utils.py         # Settings, upload validation and dataset inspection
│   ├── requirements.txt     # Python dependencies
│   └── start.bat            # Windows backend setup and development server
├── frontend/
│   ├── public/              # Static assets, including the Pyventa.ai logo
│   ├── src/
│   │   ├── components/      # Landing, upload, processing and notebook views
│   │   ├── routes/          # Client-side route configuration
│   │   ├── api.ts           # Frontend API client
│   │   └── App.tsx          # Application shell and navigation
│   ├── package.json         # Frontend dependencies and scripts
│   └── vite.config.ts       # Vite configuration and local API proxy
├── storage/users/           # Registered users' notebooks (created at runtime)
├── tmp/guest_notebooks/     # Temporary guest notebooks (created at runtime)
├── pyventa.db               # Default SQLite database (created at runtime)
└── README.md
```

## Routes

| Page | Route |
| --- | --- |
| Home | `/` |
| Create notebook | `/create` |
| Processing | `/notebook/{id}/processing` |
| Notebook preview | `/notebook/{id}` |
| Login / sign up | `/login` · `/signup` |
| Notebook history | `/my-notebooks` |

The backend API is served under `/api`. Explore its available routes using the [interactive API docs](http://localhost:8000/docs) while the backend is running.

## Build and run as a single server

To build the frontend for production:

```powershell
cd frontend
npm install
npm run build
```

When `frontend/dist` exists, FastAPI serves the built frontend from the backend origin. Start the backend as described above, then open [http://localhost:8000](http://localhost:8000).

## Deploy on Vercel

The repository is configured to run as one Vercel project: FastAPI (with the notebook kernel) runs as a Python function, and `frontend/dist` is promoted to the Vercel CDN.

- Framework preset: **FastAPI**, root directory: repository root (set in `vercel.json` / `pyproject.toml`).
- Build: `cd frontend && npm ci && npm run build` (from `[tool.vercel.scripts]` in `pyproject.toml`).
- Requirements: a PostgreSQL database (`DATABASE_URL`, e.g. the Neon integration) and a strong `JWT_SECRET`. Without `JWT_SECRET`, email/password accounts are disabled on Vercel and the app stays usable as a guest.
- Vercel limits uploads to 4.5 MB per request, so on Vercel the defaults drop to **2 MB per file / 4 MB total**, notebook execution is capped at 150 seconds, and the notebook is generated inside the upload request (Vercel functions stop after the response is sent). Finished notebooks are stored in the database, so they survive function restarts.
- Override the deployed limits with `MAX_FILE_MB`, `MAX_UPLOAD_MB`, `EXEC_TIMEOUT_SECONDS` (up to the 300s function limit), `CELL_TIMEOUT_SECONDS`, and `MAX_REPAIR_ATTEMPTS`.

## Notebook execution and deployment notes

Generated notebook code is checked before execution and run in a separate process rather than in the web server process. Execution has configurable timeouts and concurrency limits; on Linux and macOS, additional resource limits are applied. These measures are **not a complete security sandbox**, and CPU/memory limits are not applied on Windows.

Before exposing the service publicly, run notebook execution in a locked-down container or equivalent isolation environment with restricted network access, a read-only filesystem apart from its work directory, and CPU/memory quotas. Use a strong `JWT_SECRET`, HTTPS, a production database, and appropriate request rate limiting. Do not treat process isolation alone as sufficient protection for untrusted generated code.

## Technology

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Python, FastAPI, SQLModel
- **Notebook execution:** Jupyter, `nbformat`, `nbclient`
- **Data science:** pandas, NumPy, SciPy, scikit-learn, Matplotlib, Seaborn, Plotly
- **Database:** SQLite by default; PostgreSQL supported via `DATABASE_URL`
