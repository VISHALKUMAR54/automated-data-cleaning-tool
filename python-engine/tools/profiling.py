"""
Phase 1 — Data Profiling Tools (11 tools)
All functions decorated with @tool so LangChain auto-generates schemas.
"""
import json
import math
import threading
from typing import Optional

import numpy as np
import pandas as pd
from langchain_core.tools import tool
from scipy import stats

from session_store import load_version, get_current_version

# ── DataFrame cache for parallel profiling ─────────────────────────────
# When profiling runs all 11 tools in parallel, we pre-load the DF once
# and store it here so tools don't each hit disk separately.
_df_cache: dict[str, pd.DataFrame] = {}
_df_cache_lock = threading.Lock()


def preload_dataframe(session_id: str) -> pd.DataFrame:
    """Pre-load and cache the DataFrame for a session. Call before parallel tool execution."""
    df = load_version(session_id, "current")
    df.replace(r'^\s*$', np.nan, regex=True, inplace=True)
    with _df_cache_lock:
        _df_cache[session_id] = df
    return df


def clear_dataframe_cache(session_id: str):
    """Remove cached DataFrame after profiling is done."""
    with _df_cache_lock:
        _df_cache.pop(session_id, None)


def _load(session_id: str) -> pd.DataFrame:
    # Use cache if available (during parallel profiling)
    with _df_cache_lock:
        if session_id in _df_cache:
            return _df_cache[session_id].copy()
    # Fallback: load from disk (for individual tool calls outside profiling)
    df = load_version(session_id, "current")
    df.replace(r'^\s*$', np.nan, regex=True, inplace=True)
    return df


# ─────────────────────────────────────────────────────────────────────────────
# Tool 1
# ─────────────────────────────────────────────────────────────────────────────
@tool
def get_basic_info(session_id: str) -> dict:
    """Return total rows, columns, inferred dtypes, and memory usage for the dataset."""
    df = _load(session_id)
    return {
        "rows": len(df),
        "columns": len(df.columns),
        "column_names": df.columns.tolist(),
        "dtypes": {col: str(dt) for col, dt in df.dtypes.items()},
        "memory_usage_mb": round(df.memory_usage(deep=True).sum() / 1024 / 1024, 3),
    }


# ─────────────────────────────────────────────────────────────────────────────
# Tool 2
# ─────────────────────────────────────────────────────────────────────────────
@tool
def get_head_tail(session_id: str) -> dict:
    """Return the first 5 and last 5 rows of the dataset as JSON records."""
    df = _load(session_id)
    return {
        "head": df.head(5).fillna("").astype(str).to_dict(orient="records"),
        "tail": df.tail(5).fillna("").astype(str).to_dict(orient="records"),
    }


# ─────────────────────────────────────────────────────────────────────────────
# Tool 3
# ─────────────────────────────────────────────────────────────────────────────
@tool
def analyze_missing_values(session_id: str) -> dict:
    """Compute per-column missing counts, percentages, pattern classification, and overall completeness."""
    df = _load(session_id)
    total_cells = len(df) * len(df.columns) or 1

    def _classify(pct: float) -> str:
        if pct < 5:
            return "Low"
        if pct < 20:
            return "Moderate"
        if pct < 50:
            return "High"
        return "Critical"

    per_column = {}
    for col in df.columns:
        count = int(df[col].isna().sum())
        pct = round(count / len(df) * 100, 2) if len(df) else 0
        per_column[col] = {"missing_count": count, "missing_pct": pct, "pattern": _classify(pct)}

    total_missing = sum(v["missing_count"] for v in per_column.values())
    completeness = round((1 - total_missing / total_cells) * 100, 2)

    return {"per_column": per_column, "completeness_score": completeness}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 4
# ─────────────────────────────────────────────────────────────────────────────
@tool
def detect_duplicates(session_id: str) -> dict:
    """Detect exact duplicate rows: total count, percentage, and sample pairs."""
    df = _load(session_id)
    dup_mask = df.duplicated(keep=False)
    dup_df = df[dup_mask]
    total = int(df.duplicated().sum())
    pct = round(total / len(df) * 100, 2) if len(df) else 0

    samples = []
    seen = set()
    for _, row in dup_df.iterrows():
        key = tuple(row.fillna("").astype(str))
        if key not in seen:
            seen.add(key)
            samples.append(row.fillna("").astype(str).to_dict())
        if len(samples) >= 5:
            break

    return {"duplicate_count": total, "duplicate_pct": pct, "samples": samples}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 5
# ─────────────────────────────────────────────────────────────────────────────
@tool
def check_data_types(session_id: str) -> dict:
    """Identify columns where inferred dtype likely differs from actual semantic type."""
    df = _load(session_id)
    issues = {}

    for col in df.columns:
        col_issues = []
        sample = df[col].dropna()

        # Numeric stored as string
        if df[col].dtype == object:
            def _is_numeric(v):
                try:
                    float(str(v).replace(",", "").replace("$", "").replace("€", "").strip())
                    return True
                except ValueError:
                    return False

            if len(sample) > 0 and sample.apply(_is_numeric).mean() > 0.8:
                col_issues.append("Likely numeric stored as string")

        # Date stored as string
        if pd.api.types.is_object_dtype(df[col]) or pd.api.types.is_string_dtype(df[col]):
            try:
                # Use format='mixed' to handle various date formats without infer_datetime_format deprecation warning
                pd.to_datetime(sample.astype(str).head(20), format="mixed", errors="raise")
                if not sample.astype(str).head(20).str.isnumeric().all():
                    col_issues.append("Likely datetime stored as string")
            except Exception:
                pass

        # Boolean inconsistency
        bool_vals = {"true", "false", "yes", "no", "1", "0", "t", "f"}
        if df[col].dtype == object:
            unique_lower = set(str(v).lower().strip() for v in sample.unique()[:20])
            if unique_lower and unique_lower.issubset(bool_vals):
                col_issues.append("Likely boolean with inconsistent representation")

        if col_issues:
            issues[col] = col_issues

    return {"type_issues": issues}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 6
# ─────────────────────────────────────────────────────────────────────────────
@tool
def analyze_unique_values(session_id: str) -> dict:
    """Classify columns by cardinality and return top-5 frequent values for categoricals."""
    df = _load(session_id)
    result = {}

    for col in df.columns:
        n_unique = int(df[col].nunique(dropna=True))
        ratio = n_unique / len(df) if len(df) else 0

        if ratio > 0.95:
            classification = "ID"
        elif n_unique <= 20:
            classification = "Categorical"
        elif df[col].dtype == object:
            classification = "Free Text"
        else:
            classification = "Continuous Numeric"

        top5 = (
            df[col].value_counts().head(5).to_dict()
            if classification in ("Categorical", "Free Text")
            else {}
        )

        result[col] = {
            "unique_count": n_unique,
            "unique_ratio": round(ratio, 4),
            "classification": classification,
            "top_5_values": {str(k): int(v) for k, v in top5.items()},
        }

    return {"unique_analysis": result}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 7
# ─────────────────────────────────────────────────────────────────────────────
@tool
def detect_outliers(session_id: str) -> dict:
    """Detect outliers in numeric columns using both IQR and Z-score methods."""
    df = _load(session_id)
    result = {}

    for col in df.select_dtypes(include=[np.number]).columns:
        series = df[col].dropna()
        if len(series) < 4:
            continue

        # IQR
        q1, q3 = series.quantile(0.25), series.quantile(0.75)
        iqr = q3 - q1
        iqr_outliers = int(((series < q1 - 1.5 * iqr) | (series > q3 + 1.5 * iqr)).sum())

        # Z-score
        z_scores = np.abs(stats.zscore(series))
        z_outliers = int((z_scores > 3).sum())

        result[col] = {
            "iqr_outlier_count": iqr_outliers,
            "zscore_outlier_count": z_outliers,
            "iqr_lower_bound": round(float(q1 - 1.5 * iqr), 4),
            "iqr_upper_bound": round(float(q3 + 1.5 * iqr), 4),
        }

    return {"outlier_analysis": result}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 8
# ─────────────────────────────────────────────────────────────────────────────
@tool
def analyze_distribution(session_id: str) -> dict:
    """Return skewness, kurtosis, and shape classification for each numeric column."""
    df = _load(session_id)
    result = {}

    for col in df.select_dtypes(include=[np.number]).columns:
        series = df[col].dropna()
        if len(series) < 4:
            continue

        skew = float(series.skew())
        kurt = float(series.kurtosis())

        if abs(skew) < 0.5:
            shape = "Normal"
        elif skew > 1.0:
            shape = "Right-skewed"
        elif skew < -1.0:
            shape = "Left-skewed"
        else:
            shape = "Moderately skewed"

        result[col] = {
            "skewness": round(skew, 4),
            "kurtosis": round(kurt, 4),
            "distribution_shape": shape,
        }

    return {"distribution_analysis": result}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 9
# ─────────────────────────────────────────────────────────────────────────────
@tool
def detect_invalid_entries(session_id: str) -> dict:
    """Detect domain-rule violations: negative values, bad emails, bad dates, future birthdates."""
    import re
    from datetime import datetime

    df = _load(session_id)
    issues: dict[str, list] = {}

    email_re = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone_re = re.compile(r"^\+?[\d\s\-().]{7,15}$")
    now = datetime.utcnow()

    positive_hints = {"age", "salary", "price", "quantity", "amount", "count", "revenue", "cost"}
    email_hints = {"email", "mail", "e-mail"}
    phone_hints = {"phone", "mobile", "tel", "contact"}
    date_hints = {"birth", "dob", "born"}

    for col in df.columns:
        col_lower = col.lower()
        col_issues = []

        # Negative values in positive columns
        if any(h in col_lower for h in positive_hints):
            if pd.api.types.is_numeric_dtype(df[col]):
                neg_count = int((df[col].dropna() < 0).sum())
                if neg_count:
                    col_issues.append({"type": "negative_values", "count": neg_count})

        # Email validation
        if any(h in col_lower for h in email_hints) and df[col].dtype == object:
            invalid = df[col].dropna().apply(lambda v: not email_re.match(str(v).strip()))
            bad_count = int(invalid.sum())
            if bad_count:
                col_issues.append({"type": "invalid_email_format", "count": bad_count})

        # Phone validation
        if any(h in col_lower for h in phone_hints) and df[col].dtype == object:
            invalid = df[col].dropna().apply(lambda v: not phone_re.match(str(v).strip()))
            bad_count = int(invalid.sum())
            if bad_count:
                col_issues.append({"type": "invalid_phone_format", "count": bad_count})

        # Future birthdates
        if any(h in col_lower for h in date_hints):
            try:
                parsed = pd.to_datetime(df[col], errors="coerce")
                future = int((parsed > now).sum())
                if future:
                    col_issues.append({"type": "future_birthdate", "count": future})
            except Exception:
                pass

        if col_issues:
            issues[col] = col_issues

    return {"invalid_entries": issues}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 10
# ─────────────────────────────────────────────────────────────────────────────
@tool
def classify_columns(session_id: str) -> dict:
    """Final semantic classification of each column: Numerical, Categorical, DateTime, ID, Free Text, Boolean."""
    df = _load(session_id)
    classifications = {}

    bool_vals = {"true", "false", "yes", "no", "1", "0"}

    for col in df.columns:
        col_lower = col.lower()
        sample = df[col].dropna()
        n_unique = sample.nunique()
        ratio = n_unique / len(df) if len(df) else 0

        if ratio > 0.9:
            cls = "ID"
        elif pd.api.types.is_numeric_dtype(df[col]):
            cls = "Numerical"
        elif pd.api.types.is_object_dtype(df[col]) or pd.api.types.is_string_dtype(df[col]):
            # Check boolean
            unique_lower = set(str(v).lower().strip() for v in sample.unique()[:20])
            if unique_lower and unique_lower.issubset(bool_vals):
                cls = "Boolean"
            else:
                # Try datetime
                try:
                    pd.to_datetime(sample.astype(str).head(30), format="mixed", errors="raise")
                    if not sample.astype(str).head(30).str.isnumeric().all():
                        cls = "DateTime"
                    else:
                        raise ValueError()
                except Exception:
                    if ratio > 0.8:
                        cls = "Free Text"
                    elif n_unique <= 30:
                        cls = "Categorical"
                    else:
                        cls = "Free Text"
        else:
            cls = "Categorical"

        classifications[col] = cls

    return {"column_classifications": classifications}


# ─────────────────────────────────────────────────────────────────────────────
# Tool 11
# ─────────────────────────────────────────────────────────────────────────────
@tool
def check_column_quality(session_id: str) -> dict:
    """Flag constant columns, near-constant columns, high-missing columns, and high-cardinality ID-like columns."""
    df = _load(session_id)
    flags: dict[str, list] = {}

    for col in df.columns:
        col_flags = []
        n_unique = df[col].nunique(dropna=True)
        missing_pct = df[col].isna().mean() * 100
        mode_pct = (df[col].value_counts(normalize=True).iloc[0] * 100) if n_unique > 0 else 100

        if n_unique == 1:
            col_flags.append("constant_column")
        elif mode_pct >= 98:
            col_flags.append("near_constant_column")

        if missing_pct > 40:
            col_flags.append(f"high_missing_{round(missing_pct, 1)}pct")

        ratio = n_unique / len(df) if len(df) else 0
        if ratio > 0.95 and df[col].dtype == object:
            col_flags.append("likely_id_column")

        if col_flags:
            flags[col] = col_flags

    return {"column_quality_flags": flags}


# ── Export tool list ───────────────────────────────────────────────────
PROFILING_TOOLS = [
    get_basic_info,
    get_head_tail,
    analyze_missing_values,
    detect_duplicates,
    check_data_types,
    analyze_unique_values,
    detect_outliers,
    analyze_distribution,
    detect_invalid_entries,
    classify_columns,
    check_column_quality,
]
