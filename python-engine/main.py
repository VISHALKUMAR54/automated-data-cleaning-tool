"""
main.py — FastAPI application for the Python data cleaning engine.
Endpoints:
  POST /intake/upload          Gate 0 validation, save v0
  POST /profiling/run          Run all 11 Phase 1 profiling tools
  POST /graph/start            Initialise and start LangGraph run
  POST /graph/resume           Resume after human review
  GET  /graph/status/{sid}     Poll graph status
  POST /session/undo           Undo last cleaning step
  POST /session/redo           Redo undone step
  GET  /dataset/preview/{sid}  Paginated dataset preview
  GET  /export/dataset/{sid}   Download cleaned dataset
  GET  /export/pipeline/{sid}  Download pipeline JSON
  GET  /export/report/{sid}    Download PDF cleaning report
  POST /chat                   Natural language chat with agent
"""
from __future__ import annotations
import asyncio
import io
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Literal, Optional

import chardet
import numpy as np
import pandas as pd
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel

from session_store import (
    save_version,
    load_version,
    get_step_log,
    get_current_version,
    undo,
    redo,
    session_dir,
)
from tools.profiling import (
    get_basic_info, get_head_tail, analyze_missing_values, detect_duplicates,
    check_data_types, analyze_unique_values, detect_outliers, analyze_distribution,
    detect_invalid_entries, classify_columns, check_column_quality,
    preload_dataframe, clear_dataframe_cache,
)
from checkpointer import make_config
from llm import get_active_llm, get_active_llm_name, invoke_llm
from langchain_core.messages import HumanMessage, SystemMessage
from errors import engine_error_handler, EngineError

load_dotenv()

app = FastAPI(title="Auto Data Cleaner — Python Engine", version="1.0.0")

app.add_exception_handler(Exception, engine_error_handler)
app.add_exception_handler(EngineError, engine_error_handler)


@app.get('/')
async def root():
    return {"status": "ok", "service": "auto-data-cleaner-python-engine", "version": "1.0.0"}

# Lazy compiled graph
_graph = None


async def get_graph():
    global _graph
    if _graph is None:
        from graph import compile_graph
        _graph = await compile_graph()
    return _graph


# ─────────────────────────────────────────────────────────────────────────────
# Gate 0 — File Intake & Validation
# ─────────────────────────────────────────────────────────────────────────────

MAX_MB = int(os.getenv("MAX_FILE_SIZE_MB", "100"))
SUPPORTED_EXTS = {".csv", ".xlsx", ".xls", ".tsv", ".json"}

GATE0_ERROR_MESSAGES = {
    "FILE_TOO_LARGE": (
        "File too large. Please upload a file under {max_mb} MB "
        "or contact support for large file processing."
    ),
    "INVALID_FORMAT": (
        "Unsupported file format: {ext}. "
        "Supported formats: CSV, Excel (.xlsx/.xls), TSV, JSON (flat array)."
    ),
    "ENCODING_UNDETECTED": (
        "Could not reliably detect file encoding (confidence < 80%). "
        "Please specify the encoding manually or re-save the file as UTF-8."
    ),
    "INSUFFICIENT_DATA": (
        "The file does not contain enough data. "
        "At least 1 header row and 2 data rows are required."
    ),
    "MOSTLY_EMPTY": (
        "More than 95% of cells in this file are empty. "
        "Please confirm you want to proceed with this file."
    ),
    "PARSE_ERROR": (
        "The file could not be parsed. It may be corrupt, "
        "have an unexpected structure, or the extension may not match the actual format."
    ),
}


def _gate0_error(code: str, **kwargs) -> dict:
    msg = GATE0_ERROR_MESSAGES.get(code, "Upload failed.").format(**kwargs)
    return {"status": "rejected", "error_code": code, "message": msg}


def _read_dataframe(path: Path, ext: str, encoding: str) -> pd.DataFrame:
    if ext == ".csv":
        return pd.read_csv(path, encoding=encoding, sep=None, engine="python")
    if ext == ".tsv":
        return pd.read_csv(path, encoding=encoding, sep="\t")
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(path)
    if ext == ".json":
        return pd.read_json(path, orient="records")
    raise ValueError(f"Unsupported extension: {ext}")


@app.post("/intake/upload")
async def intake_upload(file: UploadFile = File(...), session_id: str = Form(...)):
    ext = Path(file.filename or "").suffix.lower()

    # 1 — Format check
    if ext not in SUPPORTED_EXTS:
        return JSONResponse(_gate0_error("INVALID_FORMAT", ext=ext), status_code=422)

    raw = await file.read()

    # 2 — Size check
    if len(raw) > MAX_MB * 1024 * 1024:
        return JSONResponse(_gate0_error("FILE_TOO_LARGE", max_mb=MAX_MB), status_code=422)

    # 3 — Encoding detection
    detection = chardet.detect(raw)
    confidence = detection.get("confidence", 0) or 0
    encoding = detection.get("encoding") or "utf-8"
    if confidence < 0.8 and ext not in (".xlsx", ".xls", ".json"):
        return JSONResponse(_gate0_error("ENCODING_UNDETECTED"), status_code=422)

    # 4 — Parse
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(raw)
            tmp_path = Path(tmp.name)
        df = _read_dataframe(tmp_path, ext, encoding)
        tmp_path.unlink(missing_ok=True)
    except Exception as e:
        return JSONResponse({**_gate0_error("PARSE_ERROR"), "detail": str(e)}, status_code=422)

    # 5 — Minimum content
    if len(df) < 2 or len(df.columns) < 1:
        return JSONResponse(_gate0_error("INSUFFICIENT_DATA"), status_code=422)

    # 6 — Mostly empty warning (non-blocking: we still accept but flag)
    empty_ratio = df.isna().sum().sum() / (len(df) * len(df.columns))
    mostly_empty_warning = empty_ratio > 0.95

    # Save v0
    save_version(session_id, df, 0)

    return {
        "status": "accepted",
        "message": "File validated and accepted.",
        "file_meta": {
            "original_name": file.filename,
            "extension": ext,
            "encoding": encoding,
            "encoding_confidence": round(confidence, 2),
            "rows": len(df),
            "columns": len(df.columns),
            "size_bytes": len(raw),
        },
        "warnings": ["mostly_empty_dataset"] if mostly_empty_warning else [],
    }


# ─────────────────────────────────────────────────────────────────────────────
# Phase 1 — Profiling
# ─────────────────────────────────────────────────────────────────────────────

def _compute_quality_score(report: dict) -> float:
    missing = report.get("missing_values", {})
    completeness = missing.get("completeness_score", 100)

    duplicates = report.get("duplicates", {})
    dup_pct = duplicates.get("duplicate_pct", 0)
    uniqueness = max(0, 100 - dup_pct)

    # Validity: penalise for invalid entries
    invalid = report.get("invalid_entries", {})
    n_cols = max(len(report.get("basic_info", {}).get("column_names", [])), 1)
    invalid_cols = len(invalid.get("invalid_entries", {}))
    validity = max(0, 100 - (invalid_cols / n_cols * 100))

    # Consistency: penalise for type issues
    type_issues = report.get("type_issues", {}).get("type_issues", {})
    consistency = max(0, 100 - (len(type_issues) / n_cols * 100))

    return round((completeness + uniqueness + validity + consistency) / 4, 2)


def get_llm_safe_report(report: dict) -> dict:
    """Create a token-efficient version of the profiling report for LLM consumption."""
    import copy
    safe_report = copy.deepcopy(report)
    
    # Remove verbose fields to stay within token limits
    keys_to_remove = ["head_tail", "distribution", "unique_values", "column_quality", "correlations"]
    for k in keys_to_remove:
        safe_report.pop(k, None)

    # Keep basic_info but only essential fields
    if "basic_info" in safe_report:
        bi = safe_report["basic_info"]
        safe_report["basic_info"] = {
            "rows": bi.get("rows"),
            "columns": bi.get("columns"),
            "column_names": bi.get("column_names"),
            "dtypes": bi.get("dtypes"),
        }

    # Keep outliers summary (critical for recommendations)
    if "outliers" in safe_report and "outlier_analysis" in safe_report["outliers"]:
        oa = safe_report["outliers"]["outlier_analysis"]
        # Only keep columns with actual outliers
        safe_report["outliers"] = {
            col: info for col, info in oa.items()
            if info.get("iqr_outlier_count", 0) > 0 or info.get("zscore_outlier_count", 0) > 0
        }

    if "duplicates" in safe_report:
        # Keep count, drop samples
        safe_report["duplicates"].pop("samples", None)
        
    if "missing_values" in safe_report and "per_column" in safe_report["missing_values"]:
        # Only keep columns with actual missing values
        safe_report["missing_values"]["per_column"] = {
            col: info for col, info in safe_report["missing_values"]["per_column"].items()
            if info.get("missing_count", 0) > 0
        }

    if "invalid_entries" in safe_report and "invalid_entries" in safe_report["invalid_entries"]:
        inv = safe_report["invalid_entries"]["invalid_entries"]
        safe_report["invalid_entries"]["invalid_entries"] = dict(list(inv.items())[:15])
        
    if "type_issues" in safe_report and "type_issues" in safe_report["type_issues"]:
        tis = safe_report["type_issues"]["type_issues"]
        safe_report["type_issues"]["type_issues"] = dict(list(tis.items())[:15])

    if "column_classifications" in safe_report and "column_classifications" in safe_report["column_classifications"]:
        safe_report["column_classifications"] = safe_report["column_classifications"]["column_classifications"]

    return safe_report


# The exact cleaning tools available — used in the prompt so the LLM never hallucinates tool names
_AVAILABLE_TOOLS_DESC = """
AVAILABLE TOOLS (use ONLY these exact tool_name values):
1. remove_duplicates — Remove exact duplicate rows. Parameters: none.
2. standardize_column_names — Lowercase column names, replace spaces with underscores. Parameters: none.
3. drop_columns — Drop specified columns. Parameters: {"columns": ["col1", "col2"]}.
4. clean_missing_values — Handle missing values in a column. Parameters: {"column": "col_name", "method": "drop_rows|mean|median|mode|constant"}.
5. group_based_imputation — Impute missing values by group. Parameters: {"column": "col", "group_by": "group_col", "method": "median|mode"}.
6. convert_data_types — Convert column type. Parameters: {"column": "col", "target_type": "int|float|datetime|bool|str"}.
7. standardize_data — Standardize text values (lowercase, strip). Parameters: {"column": "col"}.
8. clean_text_data — Strip whitespace, remove non-printable chars. Parameters: {"column": "col"}.
9. handle_outliers — Handle numeric outliers. Parameters: {"column": "col", "method": "remove_rows|cap|log_transform|flag_only"}.
10. fix_invalid_entries — Fix invalid entries (emails, negative ages, etc). Parameters: {"column": "col", "rule": "non_negative|valid_email|valid_range|nullify", "min_val": 0, "max_val": 120}.
11. process_date_columns — Parse dates to datetime format. Parameters: {"column": "col", "extract_features": false}.
12. clean_categorical_data — Merge rare categories into 'Other'. Parameters: {"column": "col", "merge_rare_threshold_pct": 1.0}.
13. normalize_data — Scale a numeric column (minmax or zscore). Parameters: {"column": "col", "method": "minmax|zscore"}.
14. validate_data — Final validation of data quality. Parameters: none.
"""


def _generate_summary_prompt(report: dict) -> str:
    safe_report = get_llm_safe_report(report)
    return (
        f"Analyze this data profiling report and provide recommendations.\n\n"
        f"{_AVAILABLE_TOOLS_DESC}\n\n"
        f"PROFILING RESULTS:\n{json.dumps(safe_report, indent=2)}\n\n"
        f"Based on the profiling results, recommend a COMPREHENSIVE cleaning pipeline using ONLY the tools listed above. "
        f"Include ALL necessary steps — handle duplicates, column names, missing values (one entry PER column that has missing values), "
        f"type conversions, outliers, invalid entries, text standardization, etc. "
        f"A typical dataset needs 8-14 steps. Each recommendation must use the exact tool_name from the list."
    )


def _build_deterministic_pipeline(report: dict) -> list[dict]:
    """
    Build a comprehensive cleaning pipeline deterministically from profiling data.
    Used as fallback when LLM returns too few steps, or to supplement LLM recommendations.
    """
    pipeline = []
    order = 1

    # 1. Always remove duplicates first
    dup_info = report.get("duplicates", {})
    if dup_info.get("duplicate_count", 0) > 0 or dup_info.get("duplicate_pct", 0) > 0:
        pipeline.append({"tool_name": "remove_duplicates", "parameters": {}, "reason": "Remove duplicate rows", "confidence": 99, "order": order})
        order += 1

    # 2. Standardize column names
    pipeline.append({"tool_name": "standardize_column_names", "parameters": {}, "reason": "Normalize column names", "confidence": 95, "order": order})
    order += 1

    # 3. Drop useless columns (>90% missing or constant)
    basic = report.get("basic_info", {})
    missing_info = report.get("missing_values", {})
    total_rows = basic.get("rows", 100)
    per_col_missing = missing_info.get("per_column", {})
    cols_to_drop = []
    for col, info in per_col_missing.items():
        pct = info.get("missing_pct", 0)
        if pct > 90:
            cols_to_drop.append(col)
    if cols_to_drop:
        pipeline.append({"tool_name": "drop_columns", "parameters": {"columns": cols_to_drop}, "reason": f"Drop columns with >90% missing: {cols_to_drop}", "confidence": 90, "order": order})
        order += 1

    # 4. Handle missing values (one per numeric column with missing)
    col_classes = report.get("column_classifications", {})
    if isinstance(col_classes, dict) and "column_classifications" in col_classes:
        col_classes = col_classes["column_classifications"]

    numeric_cols = []
    categorical_cols = []
    for col, cls in col_classes.items() if isinstance(col_classes, dict) else []:
        if cls in ("numeric", "continuous", "discrete"):
            numeric_cols.append(col)
        elif cls in ("categorical", "binary", "text"):
            categorical_cols.append(col)

    for col, info in per_col_missing.items():
        if col in cols_to_drop:
            continue
        if info.get("missing_count", 0) > 0:
            # Use median for numeric, mode for categorical
            if col in numeric_cols:
                pipeline.append({"tool_name": "clean_missing_values", "parameters": {"column": col, "method": "median"}, "reason": f"Fill missing values in '{col}' with median", "confidence": 85, "order": order})
            else:
                pipeline.append({"tool_name": "clean_missing_values", "parameters": {"column": col, "method": "mode"}, "reason": f"Fill missing values in '{col}' with mode", "confidence": 85, "order": order})
            order += 1

    # 5. Convert data types if needed
    type_issues = report.get("type_issues", {}).get("type_issues", {})
    for col, issue in (list(type_issues.items())[:5] if isinstance(type_issues, dict) else []):
        suggested = issue.get("suggested_type", "")
        if suggested and suggested in ("int", "float", "datetime", "bool", "str"):
            pipeline.append({"tool_name": "convert_data_types", "parameters": {"column": col, "target_type": suggested}, "reason": f"Convert '{col}' to {suggested}", "confidence": 80, "order": order})
            order += 1

    # 6. Standardize text columns
    for col in categorical_cols[:3]:
        if col not in cols_to_drop:
            pipeline.append({"tool_name": "standardize_data", "parameters": {"column": col}, "reason": f"Standardize text in '{col}'", "confidence": 80, "order": order})
            order += 1

    # 7. Handle outliers in numeric columns
    outlier_info = report.get("outliers", {})
    if isinstance(outlier_info, dict) and "outlier_analysis" in outlier_info:
        outlier_info = outlier_info["outlier_analysis"]
    for col, info in (list(outlier_info.items())[:3] if isinstance(outlier_info, dict) else []):
        outlier_count = info.get("iqr_outlier_count", 0) if isinstance(info, dict) else 0
        if outlier_count > 0:
            pipeline.append({"tool_name": "handle_outliers", "parameters": {"column": col, "method": "cap"}, "reason": f"Cap outliers in '{col}' ({outlier_count} detected)", "confidence": 80, "order": order})
            order += 1

    # 8. Fix invalid entries
    invalid_info = report.get("invalid_entries", {}).get("invalid_entries", {})
    for col, entries in (list(invalid_info.items())[:3] if isinstance(invalid_info, dict) else []):
        if col in numeric_cols:
            pipeline.append({"tool_name": "fix_invalid_entries", "parameters": {"column": col, "rule": "non_negative"}, "reason": f"Fix invalid entries in '{col}'", "confidence": 75, "order": order})
        else:
            pipeline.append({"tool_name": "fix_invalid_entries", "parameters": {"column": col, "rule": "nullify"}, "reason": f"Nullify invalid entries in '{col}'", "confidence": 75, "order": order})
        order += 1

    # 9. Final validation
    pipeline.append({"tool_name": "validate_data", "parameters": {}, "reason": "Final data quality validation", "confidence": 99, "order": order})

    return pipeline


@app.post("/profiling/run")
async def run_profiling(body: dict):
    try:
        import time as _time
        from concurrent.futures import ThreadPoolExecutor, as_completed

        t_start = _time.perf_counter()

        session_id: str = body.get("session_id", "")
        if not session_id:
            raise HTTPException(400, "session_id required")

        # Pre-load DataFrame ONCE into cache (all threads will read from cache)
        preload_dataframe(session_id)

        tools = [
            get_basic_info, get_head_tail, analyze_missing_values, detect_duplicates,
            check_data_types, analyze_unique_values, detect_outliers, analyze_distribution,
            detect_invalid_entries, classify_columns, check_column_quality,
        ]
        keys = [
            "basic_info", "head_tail", "missing_values", "duplicates", "type_issues",
            "unique_values", "outliers", "distribution", "invalid_entries",
            "column_classifications", "column_quality",
        ]

        # Run all 11 profiling tools in parallel using threads
        report = {}

        def _run_tool(tool_fn, key):
            try:
                result = tool_fn.invoke({"session_id": session_id})
                if isinstance(result, str):
                    result = json.loads(result)
                return key, result
            except Exception as e:
                return key, {"error": str(e)}

        with ThreadPoolExecutor(max_workers=11) as executor:
            futures = {executor.submit(_run_tool, tool, key): key for tool, key in zip(tools, keys)}
            for future in as_completed(futures):
                key, result = future.result()
                report[key] = result

        # Release cached DataFrame
        clear_dataframe_cache(session_id)

        t_profiling = _time.perf_counter()
        print(f"[profiling] Tools completed in {t_profiling - t_start:.2f}s")

        quality_score = _compute_quality_score(report)

        # Ask LLM for human-readable summary + recommended pipeline
        llm = get_active_llm()
        try:
            system_prompt = (
                'You are a data quality expert. Respond in STRICT JSON only. '
                'No markdown fences. No extra text. '
                'Schema: {"summary":"3-5 sentence plain English summary","overall_confidence":"percentage like 97 percent","recommended_pipeline":[{"tool_name":"from AVAILABLE TOOLS","parameters":{},"reason":"why","confidence":95,"order":1}]}'
                ' CRITICAL: tool_name MUST be from the AVAILABLE TOOLS list '
                'in the user message. Never invent names.'
            )
            summary_response = invoke_llm([
                SystemMessage(content=system_prompt),
                HumanMessage(content=_generate_summary_prompt(report)),
            ], is_json=True)
            content = summary_response.content
            # Handle case where content is a list of blocks (Gemini format)
            if isinstance(content, list):
                text_parts = []
                for block in content:
                    if isinstance(block, dict) and block.get("type") == "text":
                        text_parts.append(block["text"])
                    elif isinstance(block, str):
                        text_parts.append(block)
                content = " ".join(text_parts)
            content = content.strip()
            print(f"\n[profiling] LLM raw output:\n{content[:500]}\n")
                
            if content.startswith("```json"):
                content = content[7:]
            if content.startswith("```"):
                content = content[3:]
            if content.endswith("```"):
                content = content[:-3]
            content = content.strip()
            
            try:
                llm_out = json.loads(content)
            except json.JSONDecodeError:
                # Try to extract JSON from mixed content
                import re as _re
                json_match = _re.search(r'\{[\s\S]*\}', content)
                if json_match:
                    try:
                        llm_out = json.loads(json_match.group())
                    except Exception:
                        llm_out = {"summary": content, "overall_confidence": "Unknown", "recommended_pipeline": []}
                else:
                    llm_out = {"summary": content, "overall_confidence": "Unknown", "recommended_pipeline": []}
            
            # Ensure summary is a plain string, not nested JSON
            if isinstance(llm_out.get("summary"), dict):
                llm_out["summary"] = llm_out["summary"].get("text", str(llm_out["summary"]))
        except Exception as e:
            # Defensive fallback: don't let LLM failures crash the profiling endpoint
            llm_out = {"summary": f"LLM error: {str(e)}", "recommended_pipeline": []}

        t_llm = _time.perf_counter()
        print(f"[profiling] LLM call completed in {t_llm - t_profiling:.2f}s")
        print(f"[profiling] TOTAL time: {t_llm - t_start:.2f}s (tools: {t_profiling - t_start:.2f}s + LLM: {t_llm - t_profiling:.2f}s)")

        # If LLM returned too few pipeline steps, use deterministic pipeline
        llm_pipeline = llm_out.get("recommended_pipeline", [])
        if len(llm_pipeline) < 6:
            print(f"[profiling] LLM returned only {len(llm_pipeline)} steps, using deterministic pipeline instead")
            llm_pipeline = _build_deterministic_pipeline(report)
            llm_out["recommended_pipeline"] = llm_pipeline

        # Inject LLM plan into report for persistence
        report["summary"] = llm_out.get("summary", "")
        report["overall_confidence"] = llm_out.get("overall_confidence", "Unknown")
        report["recommended_pipeline"] = llm_out.get("recommended_pipeline", [])

        # Save profiling report for chat context
        try:
            sdir = session_dir(session_id)
            sdir.mkdir(parents=True, exist_ok=True)
            with open(sdir / "profiling_report.json", "w", encoding="utf-8") as f:
                json.dump(report, f)
        except Exception:
            pass

        return {
            "profiling_report": report,
            "summary": llm_out.get("summary", ""),
            "overall_confidence": llm_out.get("overall_confidence", "Unknown"),
            "recommended_pipeline": llm_out.get("recommended_pipeline", []),
            "quality_score": quality_score,
        }
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        return JSONResponse({"error": str(e), "trace": tb}, status_code=500)


# ─────────────────────────────────────────────────────────────────────────────
# Graph Control
# ─────────────────────────────────────────────────────────────────────────────

class StartBody(BaseModel):
    session_id: str
    mode: Literal["supervised", "automated"]
    profiling_report: dict = {}


class ResumeBody(BaseModel):
    session_id: str
    user_decision: dict  # { action, overrides? }


# Track active graph tasks per session to prevent concurrent runs
_active_graph_tasks: dict[str, "asyncio.Task"] = {}


@app.post("/graph/start")
async def graph_start(body: StartBody):
    graph = await get_graph()
    config = make_config(body.session_id)

    # Cancel any previous graph task for this session (prevents stale state conflicts)
    prev_task = _active_graph_tasks.pop(body.session_id, None)
    if prev_task and not prev_task.done():
        prev_task.cancel()

    # Load profiling data
    pipeline = body.profiling_report.get("recommended_pipeline", [])
    initial_state = {
        "session_id": body.session_id,
        "dataset_path": str(session_dir(body.session_id)),
        "dataset_version": 0,
        "profiling_report": body.profiling_report,

        "cleaning_plan": pipeline,
        "steps_completed": [],
        "steps_remaining": pipeline,
        "current_tool_call": None,
        "last_tool_result": None,
        "user_mode": body.mode,
        "user_decision": None,
        "agent_messages": [],
        "quality_score_before": 0,
        "quality_score_after": None,
        "llm_in_use": get_active_llm_name(),
        "error_count": 0,
        "llm_failure_timestamps": [],
        "status": "running",
        "error_message": None,
        "retry_count": 0,
    }

    # Run graph asynchronously (non-blocking — graph may pause at human_review_node)
    task = asyncio.create_task(_run_graph(graph, initial_state, config, body.session_id))
    _active_graph_tasks[body.session_id] = task

    return {"status": "running", "message": "Graph started."}


async def _run_graph(graph, initial_state: dict, config: dict, session_id: str):
    from notifier import notify_step_pending, notify_step_complete, notify_status, notify_error, notify_waiting_for_human, notify_complete
    import traceback

    try:
        notify_status(session_id, "running")
        prev_completed = []

        async for chunk in graph.astream(initial_state, config=config):
            # chunk is a dict with node_name: state_update
            for node_name, state_update in chunk.items():
                if not isinstance(state_update, dict):
                    continue

                # Detect step completion (new entry in steps_completed)
                new_completed = state_update.get("steps_completed", [])
                if new_completed and len(new_completed) > len(prev_completed):
                    latest_step = new_completed[-1]
                    notify_step_complete(session_id, {
                        "tool_name": latest_step.get("tool_name", ""),
                        "parameters": latest_step.get("parameters", {}),
                    }, latest_step.get("result", {}))
                    prev_completed = new_completed

                # Detect pending step (supervisor chose next tool)
                current_call = state_update.get("current_tool_call")
                if current_call and node_name == "supervisor_node":
                    notify_step_pending(session_id, current_call)

                # Detect error
                status = state_update.get("status")
                if status == "error":
                    notify_error(session_id, state_update.get("error_message", "Unknown error"))
                    return  # Stop processing after error

                # Detect completion
                if status == "complete":
                    quality_after = state_update.get("quality_score_after")
                    notify_complete(session_id, quality_after)
                    return  # Stop processing after completion

        # After astream ends, check if graph is interrupted (supervised mode)
        try:
            final_state = await graph.aget_state(config)
            if final_state and final_state.next:
                # Graph is paused at a node (likely human_review_node)
                pending_call = final_state.values.get("current_tool_call") if final_state.values else None
                notify_waiting_for_human(session_id, pending_call or {})
            elif final_state and final_state.values:
                fs = final_state.values
                if fs.get("status") == "complete":
                    notify_complete(session_id, fs.get("quality_score_after"))
                elif fs.get("status") == "error":
                    notify_error(session_id, fs.get("error_message", "Unknown error"))
                else:
                    # Graph finished streaming without explicit status — treat as waiting
                    notify_waiting_for_human(session_id, fs.get("current_tool_call") or {})
        except Exception as check_err:
            print(f"[graph] Post-stream state check error: {check_err}")

    except asyncio.CancelledError:
        print(f"[graph] Task cancelled for session {session_id}")
    except Exception as e:
        print(f"[graph] Error during execution: {e}\n{traceback.format_exc()}")
        try:
            notify_error(session_id, str(e))
        except Exception:
            pass


@app.post("/graph/resume")
async def graph_resume(body: ResumeBody):
    graph = await get_graph()
    config = make_config(body.session_id)

    # Verify graph is actually interrupted before resuming
    try:
        state = await graph.aget_state(config)
        if not state or not state.next:
            return {"status": "error", "message": "Graph is not in an interrupted state. Nothing to resume."}
    except Exception as e:
        return {"status": "error", "message": f"Cannot read graph state: {str(e)}"}

    # Cancel any lingering run task for this session
    prev_task = _active_graph_tasks.pop(body.session_id, None)
    if prev_task and not prev_task.done():
        prev_task.cancel()

    task = asyncio.create_task(_resume_graph(graph, body.user_decision, config, body.session_id))
    _active_graph_tasks[body.session_id] = task

    return {"status": "resumed", "message": "Graph resumed with user decision."}


async def _resume_graph(graph, user_decision: dict, config: dict, session_id: str):
    from notifier import notify_step_pending, notify_step_complete, notify_status, notify_error, notify_waiting_for_human, notify_complete
    from langgraph.types import Command
    import traceback

    try:
        notify_status(session_id, "running")
        prev_completed = []

        # Get current state to know where we are
        try:
            state = await graph.aget_state(config)
            if state and state.values:
                prev_completed = state.values.get("steps_completed", [])
        except Exception:
            pass

        # Resume the interrupted graph with the user's decision via Command
        async for chunk in graph.astream(
            Command(resume={"user_decision": user_decision}),
            config=config,
        ):
            for node_name, state_update in chunk.items():
                if not isinstance(state_update, dict):
                    continue

                new_completed = state_update.get("steps_completed", [])
                if new_completed and len(new_completed) > len(prev_completed):
                    latest_step = new_completed[-1]
                    notify_step_complete(session_id, {
                        "tool_name": latest_step.get("tool_name", ""),
                        "parameters": latest_step.get("parameters", {}),
                    }, latest_step.get("result", {}))
                    prev_completed = new_completed

                current_call = state_update.get("current_tool_call")
                if current_call and node_name == "supervisor_node":
                    notify_step_pending(session_id, current_call)

                status = state_update.get("status")
                if status == "error":
                    notify_error(session_id, state_update.get("error_message", "Unknown error"))
                    return
                elif status == "complete":
                    notify_complete(session_id, state_update.get("quality_score_after"))
                    return

        # After astream ends, check if graph is interrupted again
        try:
            final_state = await graph.aget_state(config)
            if final_state and final_state.next:
                pending_call = final_state.values.get("current_tool_call") if final_state.values else None
                notify_waiting_for_human(session_id, pending_call or {})
            elif final_state and final_state.values:
                fs = final_state.values
                if fs.get("status") == "complete":
                    notify_complete(session_id, fs.get("quality_score_after"))
                elif fs.get("status") == "error":
                    notify_error(session_id, fs.get("error_message", "Unknown error"))
                else:
                    # Graph finished streaming — check if there are remaining steps
                    if fs.get("steps_remaining"):
                        notify_waiting_for_human(session_id, fs.get("current_tool_call") or {})
                    else:
                        notify_complete(session_id, fs.get("quality_score_after"))
        except Exception:
            pass

    except asyncio.CancelledError:
        print(f"[graph] Resume task cancelled for session {session_id}")
    except Exception as e:
        print(f"[graph] Resume error: {e}\n{traceback.format_exc()}")
        try:
            notify_error(session_id, str(e))
        except Exception:
            pass


@app.get("/graph/status/{session_id}")
async def graph_status(session_id: str):
    graph = await get_graph()
    config = make_config(session_id)

    try:
        state = await graph.aget_state(config)
        if state and state.values:
            v = state.values
            status = v.get("status", "unknown")
            if state.next and "human_review_node" in state.next:
                status = "waiting_for_human"

            # Return step details so frontend can render them
            completed_raw = v.get("steps_completed", [])
            remaining_raw = v.get("steps_remaining", [])

            # Format completed steps for frontend display
            completed_display = []
            for s in completed_raw:
                if isinstance(s, dict):
                    completed_display.append({
                        "tool_name": s.get("tool_name", "Unknown"),
                        "rows_affected": s.get("rows_affected", 0),
                        "timestamp": s.get("timestamp", ""),
                    })
                else:
                    completed_display.append({"tool_name": str(s)})

            # Format remaining steps
            remaining_display = []
            for s in remaining_raw:
                if isinstance(s, dict):
                    remaining_display.append({
                        "tool_name": s.get("tool_name", "Unknown"),
                        "reason": s.get("reason", ""),
                    })
                else:
                    remaining_display.append({"tool_name": str(s)})

            return {
                "status": status,
                "dataset_version": v.get("dataset_version", 0),
                "steps_completed": completed_display,
                "steps_remaining": remaining_display,
                "current_tool_call": v.get("current_tool_call"),
                "quality_score_before": v.get("quality_score_before"),
                "quality_score_after": v.get("quality_score_after"),
                "llm_in_use": v.get("llm_in_use"),
                "error_message": v.get("error_message"),
                "step_log": get_step_log(session_id),
            }
    except Exception as e:
        print(f"[graph_status] Error: {e}")

    return {"status": "unknown", "message": "No active graph state found."}


class ChatBody(BaseModel):
    session_id: str
    message: str

@app.post("/chat")
async def handle_chat(body: ChatBody):
    try:
        dataset_context = "No profiling data available."

        # 1. Try graph state first
        try:
            graph = await get_graph()
            config = make_config(body.session_id)
            state = await graph.aget_state(config)
            if state and state.values and "profiling_report" in state.values:
                report = state.values["profiling_report"]
                safe_report = get_llm_safe_report(report)
                dataset_context = json.dumps(safe_report, indent=2)
        except Exception:
            pass

        # 2. Fallback: load profiling report from session directory
        if dataset_context == "No profiling data available.":
            try:
                sdir = session_dir(body.session_id)
                profiling_path = sdir / "profiling_report.json"
                if profiling_path.exists():
                    with open(profiling_path, "r", encoding="utf-8") as f:
                        report = json.load(f)
                    safe_report = get_llm_safe_report(report)
                    dataset_context = json.dumps(safe_report, indent=2)
            except Exception:
                pass

        # 3. Include step log for cleaning context
        step_log = get_step_log(body.session_id)
        step_context = ""
        if step_log:
            step_context = f"\n\n### CLEANING HISTORY ###\nSteps completed: {len(step_log)}\nRecent steps: {json.dumps(step_log[-5:], indent=2)}"

        response = invoke_llm([
            SystemMessage(content=(
                f"You are a helpful data cleaning assistant. Use the following context about the user's dataset to answer their question concisely and accurately.\n\n"
                f"### DATASET PROFILING CONTEXT ###\n{dataset_context}{step_context}"
            )),
            HumanMessage(content=body.message)
        ])
        return {"reply": response.content}
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        return JSONResponse({"error": str(e), "trace": tb}, status_code=500)



# ─────────────────────────────────────────────────────────────────────────────
# Undo / Redo
# ─────────────────────────────────────────────────────────────────────────────

@app.post("/session/undo")
async def session_undo(body: dict):
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(400, "session_id required")
    return undo(session_id)


@app.post("/session/redo")
async def session_redo(body: dict):
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(400, "session_id required")
    return redo(session_id)


# ─────────────────────────────────────────────────────────────────────────────
# Dataset Preview
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/dataset/preview/{session_id}")
async def dataset_preview(
    session_id: str,
    version: str = "current",
    page: int = 1,
    page_size: int = 50,
):
    try:
        df = load_version(session_id, version if version != "current" else "current")
    except FileNotFoundError:
        raise HTTPException(404, f"Dataset version '{version}' not found.")

    total_rows = len(df)
    start = (page - 1) * page_size
    end = start + page_size
    page_df = df.iloc[start:end]

    return {
        "total_rows": total_rows,
        "page": page,
        "page_size": page_size,
        "columns": df.columns.tolist(),
        "rows": page_df.fillna("").astype(str).to_dict(orient="records"),
        "step_log": get_step_log(session_id),
    }


@app.get("/dataset/analytics/{session_id}")
async def dataset_analytics(session_id: str):
    """Generate analytics data for the cleaned dataset — used for post-cleaning visualizations."""
    try:
        df = load_version(session_id, "current")
    except FileNotFoundError:
        raise HTTPException(404, "Dataset not found.")

    analytics = {}

    # 1. Column types distribution
    type_counts = df.dtypes.astype(str).value_counts().to_dict()
    analytics["column_types"] = [{"type": k, "count": v} for k, v in type_counts.items()]

    # 2. Missing values per column (after cleaning)
    missing = df.isna().sum()
    analytics["missing_values"] = [
        {"column": col, "missing": int(val), "total": len(df), "pct": round(val / len(df) * 100, 1)}
        for col, val in missing.items() if val > 0
    ]
    analytics["completeness_pct"] = round((1 - df.isna().sum().sum() / (len(df) * len(df.columns))) * 100, 1)

    # 3. Numeric column distributions (for histograms)
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    analytics["numeric_distributions"] = {}
    for col in numeric_cols[:6]:
        series = df[col].dropna()
        if len(series) == 0:
            continue
        hist, bin_edges = np.histogram(series, bins=10)
        analytics["numeric_distributions"][col] = {
            "bins": [{"range": f"{round(bin_edges[i], 1)}-{round(bin_edges[i+1], 1)}", "count": int(hist[i])} for i in range(len(hist))],
            "mean": round(float(series.mean()), 2),
            "median": round(float(series.median()), 2),
            "std": round(float(series.std()), 2),
            "min": round(float(series.min()), 2),
            "max": round(float(series.max()), 2),
        }

    # 4. Categorical column value counts (for bar/pie charts)
    cat_cols = df.select_dtypes(include=["object", "category"]).columns.tolist()
    analytics["categorical_distributions"] = {}
    for col in cat_cols[:6]:
        vc = df[col].value_counts().head(10)
        analytics["categorical_distributions"][col] = [
            {"value": str(k), "count": int(v)} for k, v in vc.items()
        ]

    # 5. Correlation matrix for numeric columns
    if len(numeric_cols) >= 2:
        corr = df[numeric_cols[:8]].corr().round(2)
        analytics["correlation"] = {
            "columns": corr.columns.tolist(),
            "matrix": corr.values.tolist(),
        }

    # 6. Data quality summary
    analytics["summary"] = {
        "total_rows": len(df),
        "total_columns": len(df.columns),
        "numeric_columns": len(numeric_cols),
        "categorical_columns": len(cat_cols),
        "total_missing": int(df.isna().sum().sum()),
        "duplicate_rows": int(df.duplicated().sum()),
    }

    return analytics


# ─────────────────────────────────────────────────────────────────────────────
# Export
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/export/dataset/{session_id}")
async def export_dataset(session_id: str, format: str = "csv"):
    try:
        df = load_version(session_id, "current")
    except FileNotFoundError:
        raise HTTPException(404, "No cleaned dataset found for this session.")

    buf = io.BytesIO()
    media_type = "text/csv"

    if format == "csv":
        df.to_csv(buf, index=False, encoding="utf-8")
        media_type = "text/csv"
    elif format == "xlsx":
        df.to_excel(buf, index=False)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif format == "json":
        buf.write(df.to_json(orient="records", date_format="iso").encode())
        media_type = "application/json"
    elif format == "parquet":
        df.to_parquet(buf, index=False, compression="snappy")
        media_type = "application/octet-stream"
    else:
        raise HTTPException(400, f"Unsupported format: {format}")

    buf.seek(0)
    return StreamingResponse(buf, media_type=media_type)


@app.get("/export/pipeline/{session_id}")
async def export_pipeline(session_id: str):
    log = get_step_log(session_id)
    pipeline = [
        {"order": i + 1, "tool_name": s["tool_name"], "parameters": s["parameters"]}
        for i, s in enumerate(log)
    ]
    return {"pipeline": pipeline, "session_id": session_id}


@app.get("/export/report/{session_id}")
async def export_report(session_id: str):
    """Generate a basic PDF cleaning report using WeasyPrint."""
    try:
        from weasyprint import HTML
    except ImportError:
        raise HTTPException(500, "WeasyPrint not installed. Run: pip install weasyprint")

    log = get_step_log(session_id)
    current_version = get_current_version(session_id)

    html_content = f"""
    <html>
    <head>
      <style>
        body {{ font-family: Arial, sans-serif; margin: 40px; color: #333; }}
        h1 {{ color: #2c3e50; }}
        h2 {{ color: #34495e; border-bottom: 1px solid #ccc; padding-bottom: 6px; }}
        table {{ border-collapse: collapse; width: 100%; margin-top: 10px; }}
        th {{ background: #2c3e50; color: white; padding: 8px; text-align: left; }}
        td {{ padding: 7px 8px; border-bottom: 1px solid #eee; }}
        tr:nth-child(even) {{ background: #f9f9f9; }}
        .badge {{ display:inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; }}
      </style>
    </head>
    <body>
      <h1>🧹 Data Cleaning Report</h1>
      <p><strong>Session:</strong> {session_id}</p>
      <p><strong>Final Dataset Version:</strong> v{current_version}</p>
      <p><strong>Total Cleaning Steps:</strong> {len(log)}</p>

      <h2>Cleaning History</h2>
      <table>
        <tr>
          <th>#</th><th>Tool</th><th>Parameters</th><th>Rows Affected</th><th>Timestamp</th>
        </tr>
        {''.join(
            f"<tr><td>{i+1}</td><td>{s['tool_name']}</td>"
            f"<td>{json.dumps(s.get('parameters', {}))}</td>"
            f"<td>{s.get('rows_affected', 0)}</td>"
            f"<td>{s.get('timestamp', '')[:19]}</td></tr>"
            for i, s in enumerate(log)
        )}
      </table>
    </body>
    </html>
    """

    pdf_bytes = HTML(string=html_content).write_pdf()
    return StreamingResponse(io.BytesIO(pdf_bytes), media_type="application/pdf")



# NOTE: The /chat endpoint is defined earlier in the file (handle_chat) and includes profiling context.



# ─────────────────────────────────────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
