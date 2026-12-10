"""Development server: restarts the API when app/ or spec/catalog.json changes.

  uv run python dev.py          (npm run dev runs this together with the Next.js dev server)

Why not `uvicorn --reload`: on Windows its reloader stops the worker with a console-wide Ctrl+C,
which also kills the Next.js dev server running in the same terminal. watchfiles stops only the
API process.
"""

from __future__ import annotations

import os
from pathlib import Path

import uvicorn
from watchfiles import run_process

HERE = Path(__file__).parent
PORT = int(os.environ.get("STUDIO_API_PORT", "8000"))


def serve() -> None:
    uvicorn.run("app.main:app", host="127.0.0.1", port=PORT)


if __name__ == "__main__":
    print(f"Puck Studio API on http://127.0.0.1:{PORT} (restarts when app/ or spec/ changes)")
    run_process(HERE / "app", HERE.parent / "spec", target=serve)
