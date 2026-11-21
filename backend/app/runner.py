"""Executes a notebook in its own process: `python -m app.runner in.ipynb out.ipynb cell_timeout`.

This process (and the Jupyter kernel it starts) is the sandbox boundary: the web server never
runs AI-generated code itself. The parent process applies OS limits where the platform allows.
"""
import os
import sys
from pathlib import Path

import nbformat
from nbclient import NotebookClient


def main() -> None:
    src, dst, cell_timeout = sys.argv[1], sys.argv[2], int(sys.argv[3])
    nb = nbformat.read(src, as_version=4)
    error = None
    client = NotebookClient(
        nb,
        timeout=cell_timeout,
        kernel_name="python3",
        allow_errors=True,
        resources={"metadata": {"path": os.getcwd()}},
    )
    try:
        client.execute()
    except Exception as exc:  # noqa: BLE001 - timeouts, dead kernels
        error = f"{type(exc).__name__}: {str(exc)[:600]}"
    nbformat.write(nb, dst)
    if error:
        Path(dst).with_suffix(".err.txt").write_text(error, encoding="utf-8")


if __name__ == "__main__":
    main()
