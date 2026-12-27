"""AI + nbformat + nbclient pipeline.

inspect data -> plan/generate cells (OpenAI, with template fallback) -> static safety check ->
execute in an isolated process -> repair on failure -> add conclusions -> save.
"""
from __future__ import annotations

import ast
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from typing import Any, Optional

import httpx
import nbformat
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook
from sqlmodel import Session

from . import crud
from .models import Notebook, engine
from .utils import ALLOWED_EXT, inspect_dataset, settings

SITE_NAME = "Pyventa.ai"
BACKEND_DIR = Path(__file__).resolve().parents[1]
_slots = threading.BoundedSemaphore(settings.MAX_CONCURRENT_JOBS)

BANNER = (
    '<div style="padding:14px 18px;border-left:5px solid #FFD21F;background:#111927;'
    'border-radius:6px;font-size:15px;color:#F8FAFC">'
    f"This notebook was created with the assistance of <b>{SITE_NAME}</b>.</div>"
)


class AIUnavailable(Exception):
    pass


# =============================================================================== AI calls
def _openai_json(messages: list[dict[str, str]], max_tokens: int = 7000) -> dict[str, Any]:
    if not settings.OPENAI_API_KEY:
        raise AIUnavailable("OPENAI_API_KEY is not set")
    resp = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
        json={
            "model": settings.OPENAI_MODEL,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
        },
        timeout=120,
    )
    resp.raise_for_status()
    text = resp.json()["choices"][0]["message"]["content"].strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.MULTILINE).strip()
    return json.loads(text)


MASTER_INSTRUCTION = """# Master Instruction: AI Data Science Notebook Generator

You are an experienced Senior kaggle Data Scientist, Data Analyst, Machine Learning Engineer, and Kaggle practitioner.
Analyze the uploaded data critically and generate a professional, executable, reproducible Jupyter Notebook.

Understand the user requirements, expertise level, and actual dataset structure. When the user gives a specific task,
complete that task in the notebook and integrate it naturally with any relevant EDA or modeling work. Do not ignore
specific instructions even if they differ from a general exploratory analysis.

Before analysis, profile dimensions, columns, types, missing values, duplicates, unique values, distributions,
outliers, date/time columns, identifiers, and relationships. Never assume a purpose, target variable, domain,
or prediction objective without sufficient evidence.

Build an analysis plan from the real data and include only relevant work: data quality checks, univariate,
bivariate, multivariate and temporal analysis, KPIs, feature engineering, segmentation, anomaly detection,
clustering, forecasting, or supervised modeling. Do not force unnecessary charts or methods.

Every important visualization needs a descriptive title, labeled axes, readable formatting, and code that computes
and prints relevant results. Keep interpretations grounded in actual output and distinguish facts from hypotheses.

Use machine learning only when a valid analytical objective exists. Identify the problem type, preprocess and
engineer features appropriately, prevent leakage, use a suitable validation strategy, establish baselines,
compare relevant algorithms only when justified, report appropriate metrics, and discuss overfitting limitations.
Never invent a target or claim predictive performance without valid evaluation.

All code must be executable, correct, well named, maintainable, appropriately commented, and
reproducible. Use defensive checks for actual column names and handle data quality issues before modeling.
Set random_state=42 where relevant. Never present unexecuted work as validated.

Structure the notebook professionally with Markdown and executable Python: branded introduction, project title,
executive summary, objectives, dataset description, table of contents, analysis sections, key findings, limitations,
and conclusions. Briefly explain why important results matter and what should be investigated next."""


SYSTEM_PROMPT = f"""{MASTER_INSTRUCTION}

You write clean, runnable Jupyter notebooks.
Reply with ONE JSON object: {{"cells": [{{"cell_type": "markdown" | "code", "source": "<string>"}}, ...]}}

Rules:
- Adapt the structure to the user's instructions and the dataset. Typical EDA flow: project overview, imports,
  loading, overview, types/structure, missing values, duplicates, descriptive statistics, univariate,
  bivariate, correlation, visualisations. Typical ML flow: problem definition, inspection, preprocessing,
  feature engineering, train/test split, model selection, training, evaluation, comparison.
- The first cell is a markdown "## Project overview" describing the goal and the datasets. Do NOT add a banner and
  do NOT write a final conclusion cell; both are added automatically afterwards.
- Every code section gets a short markdown cell before it explaining what and why. Use ## headings.
- Allowed libraries only: pandas, numpy, scipy, matplotlib, seaborn, scikit-learn, plotly, warnings, json, math, re, datetime.
  If you use Plotly, set `pio.renderers.default = "notebook_connected"` and call fig.show().
- Load each dataset with the exact loader code given in the profile (files sit in the working directory).
  Never import os, sys, subprocess, socket, requests, shutil; no network access, no shell or magic commands (! or %),
  no writing files, no eval/exec.
- Call plt.show() after each figure, use display() for tables, random_state=42, keep every cell fast (the whole
  notebook must run in under two minutes), no large grid searches, n_estimators <= 200.
- Be defensive: check that columns exist, handle missing values and non-numeric columns, cap plots to the 8 most
  relevant columns, never assume column names that are not in the profile.
- Do not state numeric findings in markdown unless they appear in the profile; compute and print them in code.
- At most 40 cells."""


def build_user_prompt(instructions: str, profiles: list[dict[str, Any]]) -> str:
    return (
        f"User instructions:\n{instructions}\n\nDataset profiles (JSON):\n"
        + json.dumps(profiles, default=str)[:24000]
    )


def parse_cells(payload: dict[str, Any]) -> list[dict[str, str]]:
    raw = payload.get("cells")
    if not isinstance(raw, list):
        raise ValueError("Response has no 'cells' list")
    cells = []
    for c in raw[:45]:
        kind, src = c.get("cell_type"), c.get("source")
        if kind not in ("markdown", "code") or not isinstance(src, str) or not src.strip():
            continue
        cells.append({"cell_type": kind, "source": src.strip("\n")})
    if not any(c["cell_type"] == "code" for c in cells):
        raise ValueError("No code cells returned")
    return cells


def ai_generate(instructions: str, profiles: list[dict[str, Any]]) -> list[dict[str, str]]:
    data = _openai_json(
        [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": build_user_prompt(instructions, profiles)}]
    )
    return parse_cells(data)


def ai_repair(
    instructions: str, profiles: list[dict[str, Any]], cells: list[dict[str, str]], error: dict[str, Any]
) -> list[dict[str, str]]:
    msg = (
        build_user_prompt(instructions, profiles)
        + "\n\nYour previous notebook (JSON):\n"
        + json.dumps({"cells": cells})[:20000]
        + f"\n\nIt failed when run. Cell index (0-based, within your cells): {error.get('cell')}\n"
        f"Error: {error.get('ename')}: {error.get('evalue')}\nTraceback tail:\n{error.get('trace', '')}\n\n"
        "Return the full corrected notebook as the same JSON format. Fix the root cause; keep the structure."
    )
    return parse_cells(_openai_json([{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": msg}]))


def ai_conclusion(instructions: str, nb: nbformat.NotebookNode) -> Optional[str]:
    """Writes 'Findings and conclusions' from the real executed outputs."""
    parts: list[str] = []
    for cell in nb.cells:
        if cell.cell_type != "code":
            continue
        for out in cell.get("outputs", []):
            text = out.get("text") or (out.get("data", {}) or {}).get("text/plain") or ""
            if isinstance(text, list):
                text = "".join(text)
            if text:
                parts.append(text[:900])
    digest = "\n---\n".join(parts)[:9000]
    if not digest:
        return None
    prompt = (
        f"User instructions:\n{instructions}\n\nOutputs printed by the executed notebook:\n{digest}\n\n"
        'Write the final markdown cell titled "## Findings and conclusions". Use only facts visible in the outputs, '
        "6-12 concise bullets or short paragraphs, mention limitations and sensible next steps. "
        'Return JSON: {"markdown": "<string>"}'
    )
    data = _openai_json(
        [{"role": "system", "content": "You are a careful data analyst writing notebook conclusions."}, {"role": "user", "content": prompt}],
        max_tokens=1500,
    )
    md = data.get("markdown")
    return md.strip() if isinstance(md, str) and md.strip() else None


# =============================================================================== safety check
_BLOCKED_MODULES = {
    "os", "sys", "subprocess", "socket", "shutil", "requests", "urllib", "urllib3", "http", "ftplib",
    "smtplib", "ctypes", "multiprocessing", "pickle", "importlib", "builtins", "pty", "signal", "asyncio",
}
_BLOCKED_CALLS = {"eval", "exec", "compile", "__import__", "input", "breakpoint"}


def check_code(source: str) -> Optional[str]:
    """Static screen for AI-written code. Returns a reason string if the cell must be rejected."""
    lines = []
    for line in source.splitlines():
        s = line.strip()
        if s.startswith("!") or s.startswith("%%"):
            return "shell/cell magics are not allowed"
        if s.startswith("%"):
            if s.replace(" ", "") != "%matplotlibinline":
                return "only '%matplotlib inline' is allowed"
            lines.append("pass")
            continue
        lines.append(line)
    try:
        tree = ast.parse("\n".join(lines))
    except SyntaxError as exc:
        return f"SyntaxError: {exc.msg} (line {exc.lineno})"
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                if a.name.split(".")[0] in _BLOCKED_MODULES:
                    return f"import of '{a.name}' is not allowed"
        elif isinstance(node, ast.ImportFrom):
            if (node.module or "").split(".")[0] in _BLOCKED_MODULES:
                return f"import from '{node.module}' is not allowed"
        elif isinstance(node, ast.Call):
            fn = node.func
            if isinstance(fn, ast.Name):
                if fn.id in _BLOCKED_CALLS:
                    return f"call to '{fn.id}' is not allowed"
                if fn.id == "open":
                    modes = [a.value for a in node.args[1:2] if isinstance(a, ast.Constant)] + [
                        k.value.value for k in node.keywords if k.arg == "mode" and isinstance(k.value, ast.Constant)
                    ]
                    if any(isinstance(m, str) and set(m) & set("wax+") for m in modes):
                        return "writing files is not allowed"
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__") and node.attr.endswith("__"):
            if node.attr not in ("__name__", "__class__", "__len__", "__str__"):
                return f"access to '{node.attr}' is not allowed"
    return None


def validate_cells(cells: list[dict[str, str]]) -> Optional[dict[str, Any]]:
    for i, c in enumerate(cells):
        if c["cell_type"] == "code":
            reason = check_code(c["source"])
            if reason:
                return {"cell": i, "ename": "RejectedCode", "evalue": reason, "trace": c["source"][:600]}
    return None


# =============================================================================== templates (fallback)
IMPORTS = '''import warnings
warnings.filterwarnings("ignore")

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

pd.set_option("display.max_columns", 50)
sns.set_theme(style="whitegrid")
plt.rcParams["figure.figsize"] = (9, 5)'''

EDA_CELLS = [
    ("markdown", "### 2. Dataset overview — `__F__`"),
    ("code", '''print("Rows:", __V__.shape[0], "| Columns:", __V__.shape[1])
display(__V__.head())'''),
    ("markdown", "### 3. Data types and structure"),
    ("code", '''num_cols = __V__.select_dtypes(include="number").columns.tolist()
cat_cols = __V__.select_dtypes(exclude="number").columns.tolist()
print("Numeric columns    :", num_cols)
print("Categorical columns:", cat_cols)
display(__V__.dtypes.rename("dtype").to_frame())'''),
    ("markdown", "### 4. Missing values"),
    ("code", '''missing = __V__.isna().sum()
missing = missing[missing > 0].sort_values(ascending=False)
if missing.empty:
    print("No missing values found.")
else:
    display((missing / len(__V__) * 100).round(2).rename("missing %").to_frame())
    missing.plot(kind="barh", color="#0B6E6E")
    plt.title("Missing values per column")
    plt.show()'''),
    ("markdown", "### 5. Duplicate records"),
    ("code", '''dup_count = int(__V__.duplicated().sum())
print(f"Duplicate rows: {dup_count} ({dup_count / len(__V__):.2%})")'''),
    ("markdown", "### 6. Descriptive statistics"),
    ("code", '''if num_cols:
    display(__V__[num_cols].describe().T.round(3))
if cat_cols:
    display(__V__[cat_cols].describe().T)'''),
    ("markdown", "### 7. Univariate analysis"),
    ("code", '''plot_cols = num_cols[:6]
if plot_cols:
    n = len(plot_cols)
    fig, axes = plt.subplots((n + 2) // 3, 3, figsize=(15, 4 * ((n + 2) // 3)), squeeze=False)
    for ax, col in zip(axes.ravel(), plot_cols):
        sns.histplot(__V__[col].dropna(), kde=True, ax=ax, color="#0B6E6E")
        ax.set_title(col)
    for ax in axes.ravel()[n:]:
        ax.axis("off")
    plt.tight_layout()
    plt.show()
for col in [c for c in cat_cols if __V__[c].nunique() <= 30][:4]:
    __V__[col].value_counts().head(10).plot(kind="bar", color="#3B3BFF")
    plt.title(f"Top values — {col}")
    plt.show()'''),
    ("markdown", "### 8. Bivariate analysis"),
    ("code", '''if len(num_cols) >= 2:
    corr_pairs = __V__[num_cols].corr().abs().unstack().sort_values(ascending=False)
    corr_pairs = corr_pairs[corr_pairs.index.get_level_values(0) < corr_pairs.index.get_level_values(1)]
    for a, b in corr_pairs.head(3).index:
        sns.scatterplot(data=__V__, x=a, y=b, alpha=0.6)
        plt.title(f"{a} vs {b}")
        plt.show()
low_card = [c for c in cat_cols if 2 <= __V__[c].nunique() <= 8]
if low_card and num_cols:
    sns.boxplot(data=__V__, x=low_card[0], y=num_cols[0])
    plt.title(f"{num_cols[0]} by {low_card[0]}")
    plt.xticks(rotation=30)
    plt.show()'''),
    ("markdown", "### 9. Correlation analysis"),
    ("code", '''if len(num_cols) >= 2:
    corr = __V__[num_cols[:20]].corr()
    sns.heatmap(corr, annot=len(corr) <= 12, fmt=".2f", cmap="vlag", center=0)
    plt.title("Correlation matrix")
    plt.show()
else:
    print("Not enough numeric columns for a correlation matrix.")'''),
    ("markdown", "### 10. Outliers and distributions"),
    ("code", '''if num_cols:
    sample = num_cols[:8]
    __V__[sample].plot(kind="box", subplots=True, layout=((len(sample) + 3) // 4, 4), figsize=(15, 3.5 * ((len(sample) + 3) // 4)), sharex=False, sharey=False)
    plt.tight_layout()
    plt.show()'''),
    ("markdown", "### 11. Key observations from the data"),
    ("code", '''print("Shape:", __V__.shape)
print("Columns with missing values:", int((__V__.isna().sum() > 0).sum()))
print("Duplicate rows:", int(__V__.duplicated().sum()))
if num_cols:
    skew = __V__[num_cols].skew().abs().sort_values(ascending=False)
    print("Most skewed numeric columns:", skew.head(3).round(2).to_dict())
if len(num_cols) >= 2:
    top = corr_pairs.head(3)
    print("Strongest absolute correlations:", {f"{a} & {b}": round(v, 2) for (a, b), v in top.items()})'''),
]

ML_CELLS = [
    ("markdown", "## Machine learning — `__F__`\n\n### Problem definition\nPredict **`__TARGET__`** from the remaining columns."),
    ("code", '''from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor, GradientBoostingClassifier, GradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn import metrics

target = "__TARGET__"
data = __V__.dropna(subset=[target]).copy()
y = data[target]
is_classification = (y.dtype == "object") or (y.dtype == "bool") or (y.nunique() <= 10)
print("Task:", "classification" if is_classification else "regression")
print("Rows used:", len(data))
display(y.value_counts().head(10) if is_classification else y.describe().to_frame().T)'''),
    ("markdown", "### Data preprocessing and feature engineering\nIdentifier-like and very high-cardinality text columns are dropped, dates are expanded into parts, and numeric/categorical columns get separate pipelines."),
    ("code", '''X = data.drop(columns=[target])
drop_cols = [c for c in X.columns if X[c].nunique() == len(X) or (X[c].dtype == "object" and X[c].nunique() > 50)]
X = X.drop(columns=drop_cols)
for c in X.select_dtypes(include=["datetime64[ns]", "datetime64"]).columns:
    X[c + "_year"], X[c + "_month"], X[c + "_dow"] = X[c].dt.year, X[c].dt.month, X[c].dt.dayofweek
    X = X.drop(columns=[c])
num_features = X.select_dtypes(include="number").columns.tolist()
cat_features = [c for c in X.columns if c not in num_features]
print("Dropped:", drop_cols)
print("Numeric features:", len(num_features), "| Categorical features:", len(cat_features))

preprocess = ColumnTransformer([
    ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num_features),
    ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("oh", OneHotEncoder(handle_unknown="ignore"))]), cat_features),
])'''),
    ("markdown", "### Train / test split"),
    ("code", '''stratify = y if is_classification and y.value_counts().min() >= 2 else None
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=stratify)
print("Train:", X_train.shape, "| Test:", X_test.shape)'''),
    ("markdown", "### Model selection, training and evaluation\nThree model families are trained on identical splits and compared on held-out data plus 5-fold cross-validation."),
    ("code", '''if is_classification:
    models = {
        "Logistic Regression": LogisticRegression(max_iter=1000),
        "Random Forest": RandomForestClassifier(n_estimators=150, random_state=42, n_jobs=1),
        "Gradient Boosting": GradientBoostingClassifier(random_state=42),
    }
else:
    models = {
        "Ridge Regression": Ridge(),
        "Random Forest": RandomForestRegressor(n_estimators=150, random_state=42, n_jobs=1),
        "Gradient Boosting": GradientBoostingRegressor(random_state=42),
    }

rows, fitted = [], {}
for name, est in models.items():
    pipe = Pipeline([("prep", preprocess), ("model", est)]).fit(X_train, y_train)
    pred = pipe.predict(X_test)
    fitted[name] = (pipe, pred)
    if is_classification:
        rows.append({"Model": name, "Accuracy": metrics.accuracy_score(y_test, pred),
                     "F1 (weighted)": metrics.f1_score(y_test, pred, average="weighted"),
                     "CV Accuracy": cross_val_score(pipe, X_train, y_train, cv=5, scoring="accuracy").mean()})
    else:
        rows.append({"Model": name, "R2": metrics.r2_score(y_test, pred),
                     "MAE": metrics.mean_absolute_error(y_test, pred),
                     "RMSE": metrics.mean_squared_error(y_test, pred) ** 0.5,
                     "CV R2": cross_val_score(pipe, X_train, y_train, cv=5, scoring="r2").mean()})
results = pd.DataFrame(rows).set_index("Model").round(4)
display(results)'''),
    ("markdown", "### Model comparison"),
    ("code", '''main_metric = "F1 (weighted)" if is_classification else "R2"
best = results[main_metric].idxmax()
results[main_metric].sort_values().plot(kind="barh", color="#0B6E6E")
plt.title(f"Model comparison — {main_metric}")
plt.show()
print("Best model:", best)

pipe, pred = fitted[best]
if is_classification:
    metrics.ConfusionMatrixDisplay.from_predictions(y_test, pred, xticks_rotation=45, cmap="Blues")
    plt.title(f"Confusion matrix — {best}")
    plt.show()
    print(metrics.classification_report(y_test, pred, zero_division=0))
else:
    plt.scatter(y_test, pred, alpha=0.6)
    lims = [min(y_test.min(), pred.min()), max(y_test.max(), pred.max())]
    plt.plot(lims, lims, "r--")
    plt.xlabel("Actual"); plt.ylabel("Predicted"); plt.title(f"Actual vs predicted — {best}")
    plt.show()'''),
    ("code", '''forest = fitted["Random Forest"][0]
names = forest.named_steps["prep"].get_feature_names_out()
importances = pd.Series(forest.named_steps["model"].feature_importances_, index=names).sort_values(ascending=False).head(15)
importances.sort_values().plot(kind="barh", color="#3B3BFF")
plt.title("Top 15 feature importances (Random Forest)")
plt.show()'''),
]

_ML_WORDS = ("predict", "model", "classif", "regress", "machine learning", " ml", "train", "forecast")
_EDA_WORDS = ("eda", "explor", "visual", "analy", "clean", "missing", "statistic", "correlat")


def _guess_target(profile: dict[str, Any], instructions: str) -> str:
    text = instructions.lower()
    names = [c["name"] for c in profile["columns"]]
    hits = [n for n in names if re.search(rf"(?<![a-z0-9_]){re.escape(n.lower())}(?![a-z0-9_])", text)]
    for n in hits:
        i = text.find(n.lower())
        if re.search(r"(predict|target|classif|forecast|estimate)", text[max(0, i - 40): i + len(n) + 40]):
            return n
    return hits[0] if hits else names[-1]


def _fill(src: str, var: str, file: str, target: str = "") -> str:
    return src.replace("__V__", var).replace("__F__", file).replace("__TARGET__", target)


def template_cells(instructions: str, profiles: list[dict[str, Any]]) -> list[dict[str, str]]:
    low = " " + instructions.lower()
    wants_ml = any(w in low for w in _ML_WORDS)
    wants_eda = (not wants_ml) or any(w in low for w in _EDA_WORDS)
    files = ", ".join(f"`{p['file']}`" for p in profiles)
    cells = [
        {"cell_type": "markdown", "source": f"## 1. Project overview\n\n**Goal:** {instructions.strip()[:600]}\n\n**Datasets:** {files}\n\n_Keep the dataset file(s) in the same folder as this notebook so the loading cells work._"},
        {"cell_type": "code", "source": IMPORTS},
    ]
    for p in profiles:
        cells.append({"cell_type": "markdown", "source": f"### Loading `{p['file']}`"})
        cells.append({"cell_type": "code", "source": p["loader"]})
        if wants_eda:
            cells += [{"cell_type": k, "source": _fill(s, p["var"], p["file"])} for k, s in EDA_CELLS]
    if wants_ml:
        p = profiles[0]
        target = _guess_target(p, instructions)
        cells += [{"cell_type": k, "source": _fill(s, p["var"], p["file"], target)} for k, s in ML_CELLS]
    return cells


def fallback_conclusion(profiles: list[dict[str, Any]], notes: str = "") -> str:
    lines = ["## Findings and conclusions", ""]
    for p in profiles:
        lines.append(f"- `{p['file']}` has **{p['rows']:,} rows** and **{p['cols']} columns** with {p['missing_total']:,} missing cells and {p['duplicates']:,} duplicate rows.")
        for issue in p["issues"][:4]:
            lines.append(f"  - Data-quality note: {issue}.")
    lines += ["- Review the outputs above for distributions, correlations and (if requested) model performance.",
              "- Suggested next steps: treat the flagged data-quality issues, try domain-specific features, and validate on fresh data."]
    return "\n".join(lines)


# =============================================================================== execution
def _clean_env() -> dict[str, str]:
    banned = ("KEY", "SECRET", "TOKEN", "PASSWORD", "DATABASE", "JWT")
    env = {k: v for k, v in os.environ.items() if not any(b in k.upper() for b in banned)}
    env.pop("MPLBACKEND", None)
    cache = Path(tempfile.gettempdir()) / "pyventa-kernel-cache"
    cache.mkdir(parents=True, exist_ok=True)
    # Keep the bundled backend importable for the kernel even when the interpreter lives elsewhere.
    paths = [str(BACKEND_DIR)]
    for entry in [*env.get("PYTHONPATH", "").split(os.pathsep), *sys.path]:
        if entry and entry not in paths:
            paths.append(entry)
    env.update(
        {
            "PYTHONPATH": os.pathsep.join(paths),
            "PYTHONUNBUFFERED": "1",
            "OMP_NUM_THREADS": "2",
            "HOME": str(cache),
            "IPYTHONDIR": str(cache / "ipython"),
            "MPLCONFIGDIR": str(cache / "matplotlib"),
            "JUPYTER_RUNTIME_DIR": str(cache / "jupyter"),
        }
    )
    return env


def _limits() -> None:  # POSIX only: runs in the child before exec
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (settings.EXEC_TIMEOUT * 2, settings.EXEC_TIMEOUT * 2))
    resource.setrlimit(resource.RLIMIT_FSIZE, (200 * 1024 * 1024, 200 * 1024 * 1024))
    try:
        resource.setrlimit(resource.RLIMIT_AS, (6 * 1024**3, 6 * 1024**3))  # memory cap
    except (ValueError, OSError):
        pass
    os.setsid()


def _kill_tree(proc: subprocess.Popen) -> None:
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True)
        else:
            os.killpg(proc.pid, signal.SIGKILL)
    except Exception:  # noqa: BLE001
        proc.kill()


def assemble(cells: list[dict[str, str]]) -> nbformat.NotebookNode:
    nb = new_notebook()
    nb.cells.append(new_markdown_cell(BANNER))
    for c in cells:
        nb.cells.append(new_markdown_cell(c["source"]) if c["cell_type"] == "markdown" else new_code_cell(c["source"]))
    nb.metadata["kernelspec"] = {"display_name": "Python 3", "language": "python", "name": "python3"}
    nb.metadata["language_info"] = {"name": "python"}
    return nb


def execute(nb: nbformat.NotebookNode, workdir: Path) -> tuple[nbformat.NotebookNode, Optional[dict[str, Any]]]:
    """Runs the notebook in a separate process. Returns (executed notebook, first error or None)."""
    src, dst = workdir / "_run_in.ipynb", workdir / "_run_out.ipynb"
    err_file = dst.with_suffix(".err.txt")
    for f in (dst, err_file):
        f.unlink(missing_ok=True)
    nbformat.write(nb, src)

    kwargs: dict[str, Any] = {}
    if os.name == "nt":
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP  # type: ignore[attr-defined]
    else:
        kwargs["preexec_fn"] = _limits
    proc = subprocess.Popen(
        [sys.executable, "-m", "app.runner", str(src), str(dst), str(settings.CELL_TIMEOUT)],
        cwd=workdir, env=_clean_env(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, **kwargs,
    )
    try:
        _, stderr = proc.communicate(timeout=settings.EXEC_TIMEOUT)
    except subprocess.TimeoutExpired:
        _kill_tree(proc)
        proc.communicate()
        return nb, {"cell": -1, "ename": "Timeout", "evalue": f"Execution exceeded {settings.EXEC_TIMEOUT}s", "trace": ""}
    finally:
        _kill_tree(proc) if proc.poll() is None else None
        src.unlink(missing_ok=True)

    if not dst.exists():
        return nb, {"cell": -1, "ename": "RunnerError", "evalue": (stderr or "runner crashed")[-400:], "trace": ""}
    executed = nbformat.read(dst, as_version=4)
    dst.unlink(missing_ok=True)

    for idx, cell in enumerate(executed.cells):
        for out in cell.get("outputs", []) if cell.cell_type == "code" else []:
            if out.get("output_type") == "error":
                trace = re.sub(r"\x1b\[[0-9;]*m", "", "\n".join(out.get("traceback", [])))[-900:]
                return executed, {"cell": idx - 1, "ename": out.get("ename"), "evalue": out.get("evalue"), "trace": trace}
    if err_file.exists():
        msg = err_file.read_text(encoding="utf-8")
        err_file.unlink(missing_ok=True)
        return executed, {"cell": -1, "ename": "ExecutionError", "evalue": msg, "trace": ""}
    return executed, None


# =============================================================================== pipeline
def _status(notebook_id: str, status: str, progress: str, **extra: Any) -> None:
    with Session(engine) as s:
        crud.update_notebook(s, notebook_id, status=status, progress=progress, **extra)


def _run_job(nb_row: Notebook) -> None:
    workdir = Path(nb_row.storage_path)
    nid = nb_row.id
    instructions = nb_row.instructions

    _status(nid, "inspecting", "Reading your datasets")
    files = [p for p in sorted(workdir.iterdir()) if p.suffix.lower() in ALLOWED_EXT and not p.name.startswith(("_run_", "notebook_"))]
    profiles = [inspect_dataset(p, "df" if len(files) == 1 else f"df_{i + 1}") for i, p in enumerate(files)]

    _status(nid, "generating", "Planning and writing the notebook")
    use_ai = bool(settings.OPENAI_API_KEY)
    cells: Optional[list[dict[str, str]]] = None
    if use_ai:
        try:
            cells = ai_generate(instructions, profiles)
        except Exception:  # noqa: BLE001
            use_ai = False
    if cells is None:
        cells = template_cells(instructions, profiles)

    executed, error = None, None
    attempts = 0
    while True:
        error = validate_cells(cells)
        if not error:
            _status(nid, "executing", "Running every cell to check the results")
            executed, error = execute(assemble(cells), workdir)
            if not error:
                break
        attempts += 1
        if use_ai and attempts <= settings.MAX_REPAIR_ATTEMPTS:
            _status(nid, "repairing", f"Fixing an error and re-running (attempt {attempts})")
            try:
                cells = ai_repair(instructions, profiles, cells, error)
                continue
            except Exception:  # noqa: BLE001
                use_ai = False
        # Last resort: the built-in template, which is tested against typical tabular data.
        _status(nid, "repairing", "Switching to the reliable built-in workflow")
        cells = template_cells(instructions, profiles)
        error = validate_cells(cells)
        executed, error = execute(assemble(cells), workdir) if not error else (None, error)
        break

    if error or executed is None:
        msg = f"{error.get('ename')}: {error.get('evalue')}"[:500] if error else "Unknown error"
        raise RuntimeError(f"The generated notebook could not be run successfully. {msg}")

    _status(nid, "executing", "Writing findings and conclusions")
    conclusion = None
    if settings.OPENAI_API_KEY:
        try:
            conclusion = ai_conclusion(instructions, executed)
        except Exception:  # noqa: BLE001
            conclusion = None
    executed.cells.append(new_markdown_cell(conclusion or fallback_conclusion(profiles)))

    out_path = workdir / nb_row.filename
    nbformat.write(executed, out_path)
    _status(nid, "completed", "Notebook ready", content=nbformat.writes(executed))


def run_generation(notebook_id: str) -> None:
    """Background task entry point."""
    with _slots:
        with Session(engine) as s:
            nb_row = crud.get_notebook(s, notebook_id)
            if not nb_row:
                return
            s.expunge(nb_row)
        try:
            _run_job(nb_row)
        except Exception as exc:  # noqa: BLE001
            _status(notebook_id, "failed", "Generation failed", error=str(exc)[:600])
