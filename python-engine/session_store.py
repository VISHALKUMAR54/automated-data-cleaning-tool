"""
Manages per-session dataset versions on disk.
Each version is stored as a compressed Parquet file:
  data_sessions/<session_id>/v0.parquet   ← original (never modified)
  data_sessions/<session_id>/v1.parquet
  ...
  data_sessions/<session_id>/v_final.parquet
"""
import os
import json
import shutil
from pathlib import Path
from datetime import datetime

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent / "data_sessions"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def session_dir(session_id: str) -> Path:
    d = DATA_DIR / session_id
    d.mkdir(parents=True, exist_ok=True)
    return d


# ── Dataset I/O ────────────────────────────────────────────────────────

def save_version(session_id: str, df: pd.DataFrame, version: int) -> str:
    # Prefer parquet with snappy if available, otherwise fall back to CSV
    p_parquet = session_dir(session_id) / f"v{version}.parquet"
    # Check for available parquet engines before attempting to write
    try:
        import importlib

        has_pyarrow = importlib.util.find_spec('pyarrow') is not None
        has_fastparquet = importlib.util.find_spec('fastparquet') is not None
    except Exception:
        has_pyarrow = False
        has_fastparquet = False

    if has_pyarrow or has_fastparquet:
        try:
            df.to_parquet(p_parquet, compression="snappy", index=False)
            return str(p_parquet)
        except Exception:
            pass

    csvp = session_dir(session_id) / f"v{version}.csv"
    df.to_csv(csvp, index=False, encoding="utf-8")
    return str(csvp)


def load_version(session_id: str, version: int | str) -> pd.DataFrame:
    if version == "current":
        version = _latest_version(session_id)
    d = session_dir(session_id)
    p_parquet = d / f"v{version}.parquet"
    p_csv = d / f"v{version}.csv"
    if p_parquet.exists():
        return pd.read_parquet(p_parquet)
    if p_csv.exists():
        return pd.read_csv(p_csv)
    raise FileNotFoundError(f"Version {version} not found for session {session_id}")


def load_original(session_id: str) -> pd.DataFrame:
    return load_version(session_id, 0)


def _latest_version(session_id: str) -> int:
    d = session_dir(session_id)
    versions = []
    for p in d.glob('v*.*'):
        stem = p.stem
        if stem.startswith('v') and stem[1:].isdigit():
            versions.append(int(stem[1:]))
    return max(versions) if versions else 0


def get_current_version(session_id: str) -> int:
    return _latest_version(session_id)


# ── Step log ────────────────────────────────────────────────────────────

def _log_path(session_id: str) -> Path:
    return session_dir(session_id) / "step_log.json"


def append_step_log(session_id: str, entry: dict):
    path = _log_path(session_id)
    log = json.loads(path.read_text()) if path.exists() else []
    log.append({**entry, "timestamp": datetime.utcnow().isoformat()})
    path.write_text(json.dumps(log, indent=2))


def get_step_log(session_id: str) -> list[dict]:
    path = _log_path(session_id)
    return json.loads(path.read_text()) if path.exists() else []


# ── Undo / Redo ────────────────────────────────────────────────────────

def undo(session_id: str) -> dict:
    """Revert to the previous version. Returns new current version info."""
    current = _latest_version(session_id)
    if current == 0:
        return {"status": "error", "message": "Nothing to undo — already at original version."}

    # Remove current version file
    d = session_dir(session_id)
    # remove both parquet and csv variants if present
    for ext in ("parquet", "csv"):
        try:
            (d / f"v{current}.{ext}").unlink(missing_ok=True)
        except Exception:
            pass

    # Pop last step log entry and push to redo stack
    log = get_step_log(session_id)
    if log:
        undone = log.pop()
        _push_redo(session_id, undone)
        _log_path(session_id).write_text(json.dumps(log, indent=2))

    new_version = _latest_version(session_id)
    return {"status": "ok", "version": new_version, "message": f"Reverted to v{new_version}."}


def redo(session_id: str) -> dict:
    """Re-apply the most recently undone step."""
    stack = _get_redo_stack(session_id)
    if not stack:
        return {"status": "error", "message": "Nothing to redo."}

    # The redo stack stores step log entries — the graph must re-execute the tool.
    # We return the step for the caller to re-apply.
    entry = stack.pop()
    _save_redo_stack(session_id, stack)
    return {"status": "ok", "step_to_reapply": entry}


def _redo_path(session_id: str) -> Path:
    return session_dir(session_id) / "redo_stack.json"


def _get_redo_stack(session_id: str) -> list[dict]:
    p = _redo_path(session_id)
    return json.loads(p.read_text()) if p.exists() else []


def _save_redo_stack(session_id: str, stack: list[dict]):
    _redo_path(session_id).write_text(json.dumps(stack, indent=2))


def _push_redo(session_id: str, entry: dict):
    stack = _get_redo_stack(session_id)
    stack.append(entry)
    _save_redo_stack(session_id, stack)


def clear_redo_stack(session_id: str):
    _redo_path(session_id).unlink(missing_ok=True)


# ── Cleanup ────────────────────────────────────────────────────────────

def delete_session_data(session_id: str):
    d = session_dir(session_id)
    if d.exists():
        shutil.rmtree(d)
