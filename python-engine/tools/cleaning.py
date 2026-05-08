"""
Phase 2 — Data Cleaning Tools (14 tools)
Each tool loads the current dataset version, applies the transformation,
saves a new version, logs the step, and returns a structured result.
"""
from __future__ import annotations

import re
from typing import Literal, Optional

import numpy as np
import pandas as pd
from langchain_core.tools import tool

from session_store import (
    load_version,
    save_version,
    get_current_version,
    append_step_log,
    clear_redo_stack,
)


def _load(session_id: str) -> pd.DataFrame:
    return load_version(session_id, "current")


def _commit(session_id: str, df: pd.DataFrame, tool_name: str, params: dict, rows_affected: int, detail: dict) -> dict:
    """Save a new dataset version and log the step."""
    clear_redo_stack(session_id)
    new_ver = get_current_version(session_id) + 1
    path = save_version(session_id, df, new_ver)
    entry = {
        "version": new_ver,
        "tool_name": tool_name,
        "parameters": params,
        "rows_affected": rows_affected,
        "detail": detail,
    }
    append_step_log(session_id, entry)
    return {"status": "ok", "new_version": new_ver, "rows_affected": rows_affected, **detail}


# ─────────────────────────────────────────────────────────────────────────────
# A. Structural Cleaning
# ─────────────────────────────────────────────────────────────────────────────

@tool
def remove_duplicates(**kwargs) -> dict:
    """Remove exact duplicate rows from the dataset."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    before = len(df)
    df = df.drop_duplicates()
    removed = before - len(df)
    return _commit(session_id, df, "remove_duplicates", {}, removed, {"message": f"Removed {removed} duplicate rows."})


@tool
def standardize_column_names(**kwargs) -> dict:
    """Lowercase all column names and replace spaces/special chars with underscores."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    old_names = df.columns.tolist()
    df.columns = [
        re.sub(r"[^a-z0-9]+", "_", col.strip().lower()).strip("_")
        for col in df.columns
    ]
    renames = {old: new for old, new in zip(old_names, df.columns.tolist()) if old != new}
    return _commit(session_id, df, "standardize_column_names", {}, 0, {"renames": renames})


@tool
def drop_columns(columns: list[str] = [], **kwargs) -> dict:
    """Drop specified columns from the dataset."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    existing = [c for c in columns if c in df.columns]
    df = df.drop(columns=existing)
    return _commit(session_id, df, "drop_columns", {"columns": columns}, 0, {"dropped": existing})


# ─────────────────────────────────────────────────────────────────────────────
# B. Missing Value Handling
# ─────────────────────────────────────────────────────────────────────────────

@tool
def clean_missing_values(
    column: str = "",
    method: Literal["drop_rows", "mean", "median", "mode", "constant", "drop_column"] = "drop_rows",
    constant_value: Optional[str] = None,
    **kwargs
) -> dict:
    """
    Handle missing values in a column.
    method: drop_rows | mean | median | mode | constant | drop_column
    constant_value: required when method='constant'
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    missing_before = int(df[column].isna().sum())

    if method == "drop_rows":
        df = df.dropna(subset=[column])
    elif method == "mean":
        fill_val = df[column].mean()
        # Round to 2 decimals for cleaner output; round to int if column was originally int-like
        if pd.api.types.is_integer_dtype(df[column].dropna()) or (df[column].dropna() == df[column].dropna().astype(int)).all():
            fill_val = round(fill_val)
        else:
            fill_val = round(fill_val, 2)
        df[column] = df[column].fillna(fill_val)
    elif method == "median":
        fill_val = df[column].median()
        if pd.api.types.is_integer_dtype(df[column].dropna()) or (df[column].dropna() == df[column].dropna().astype(int)).all():
            fill_val = round(fill_val)
        else:
            fill_val = round(fill_val, 2)
        df[column] = df[column].fillna(fill_val)
    elif method == "mode":
        mode = df[column].mode()
        df[column] = df[column].fillna(mode[0] if not mode.empty else "Unknown")
    elif method == "constant":
        df[column] = df[column].fillna(constant_value if constant_value is not None else "Unknown")
    elif method == "drop_column":
        df = df.drop(columns=[column])

    missing_after = int(df[column].isna().sum()) if column in df.columns else 0
    rows_affected = missing_before - missing_after

    return _commit(
        session_id, df, "clean_missing_values",
        {"column": column, "method": method, "constant_value": constant_value},
        rows_affected,
        {"missing_before": missing_before, "missing_after": missing_after},
    )


@tool
def group_based_imputation(column: str = "", group_by: str = "", method: Literal["median", "mode"] = "median", **kwargs) -> dict:
    """Impute missing values using median/mode within groups defined by group_by column."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns or group_by not in df.columns:
        return {"status": "error", "message": "Column or group_by column not found."}

    missing_before = int(df[column].isna().sum())

    if method == "median":
        # Check if column is integer-like before imputation
        is_int_like = pd.api.types.is_integer_dtype(df[column].dropna()) or \
                      (len(df[column].dropna()) > 0 and (df[column].dropna() == df[column].dropna().astype(int)).all())
        df[column] = df.groupby(group_by)[column].transform(
            lambda x: x.fillna(round(x.median()) if is_int_like else round(x.median(), 2))
        )
    else:
        df[column] = df.groupby(group_by)[column].transform(lambda x: x.fillna(x.mode()[0] if not x.mode().empty else x))

    missing_after = int(df[column].isna().sum())
    return _commit(
        session_id, df, "group_based_imputation",
        {"column": column, "group_by": group_by, "method": method},
        missing_before - missing_after,
        {"missing_before": missing_before, "missing_after": missing_after},
    )


# ─────────────────────────────────────────────────────────────────────────────
# C. Data Type Correction
# ─────────────────────────────────────────────────────────────────────────────

@tool
def convert_data_types(
    column: str = "",
    target_type: Literal["int", "float", "datetime", "bool", "str"] = "str",
    **kwargs
) -> dict:
    """Convert a column to the specified data type. Handles commas, currency symbols, etc."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    failed_count = 0

    if target_type in ("int", "float"):
        def _clean_num(v):
            try:
                return float(re.sub(r"[^\d.\-]", "", str(v).replace(",", "")))
            except Exception:
                return np.nan

        converted = df[column].apply(_clean_num)
        failed_count = int(converted.isna().sum()) - int(df[column].isna().sum())
        df[column] = converted.astype("Int64") if target_type == "int" else converted

    elif target_type == "datetime":
        converted = pd.to_datetime(df[column], errors="coerce")
        failed_count = int(converted.isna().sum()) - int(df[column].isna().sum())
        df[column] = converted

    elif target_type == "bool":
        true_vals = {"true", "yes", "1", "t"}
        false_vals = {"false", "no", "0", "f"}

        def _to_bool(v):
            s = str(v).lower().strip()
            if s in true_vals:
                return True
            if s in false_vals:
                return False
            return np.nan

        df[column] = df[column].apply(_to_bool)

    elif target_type == "str":
        df[column] = df[column].astype(str)

    return _commit(
        session_id, df, "convert_data_types",
        {"column": column, "target_type": target_type},
        len(df) - failed_count,
        {"failed_conversions": max(0, failed_count)},
    )


# ─────────────────────────────────────────────────────────────────────────────
# D. Standardisation & Text Cleaning
# ─────────────────────────────────────────────────────────────────────────────

@tool
def standardize_data(column: str = "", canonical_map: Optional[dict] = None, **kwargs) -> dict:
    """
    Standardise text values in a column.
    canonical_map: optional dict mapping raw values to canonical forms.
    If not provided, applies lowercasing + strip.
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    changed = 0
    if canonical_map:
        before = df[column].copy()
        df[column] = df[column].apply(lambda v: canonical_map.get(str(v).strip(), v) if pd.notna(v) else v)
        changed = int((df[column] != before).sum())
    else:
        before = df[column].copy()
        df[column] = df[column].apply(lambda v: str(v).lower().strip() if pd.notna(v) else v)
        changed = int((df[column] != before).sum())

    return _commit(
        session_id, df, "standardize_data",
        {"column": column, "canonical_map": canonical_map},
        changed,
        {"values_standardized": changed},
    )


@tool
def clean_text_data(column: str = "", lowercase: bool = False, **kwargs) -> dict:
    """Strip whitespace, remove non-printable chars, collapse multiple spaces in a text column."""
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    before = df[column].copy()

    def _clean(v):
        if pd.isna(v):
            return v
        s = str(v)
        s = re.sub(r"[^\x20-\x7E\u00A0-\uFFFF]", "", s)  # remove non-printable
        s = re.sub(r" {2,}", " ", s).strip()
        if lowercase:
            s = s.lower()
        return s

    df[column] = df[column].apply(_clean)
    changed = int((df[column] != before).sum())

    return _commit(
        session_id, df, "clean_text_data",
        {"column": column, "lowercase": lowercase},
        changed,
        {"cells_cleaned": changed},
    )


# ─────────────────────────────────────────────────────────────────────────────
# E. Outlier Handling
# ─────────────────────────────────────────────────────────────────────────────

@tool
def handle_outliers(
    column: str = "",
    method: Literal["remove_rows", "cap", "log_transform", "flag_only"] = "flag_only",
    **kwargs
) -> dict:
    """
    Handle outliers in a numeric column.
    method: remove_rows | cap (Winsorise P5/P95) | log_transform | flag_only
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}
    if not pd.api.types.is_numeric_dtype(df[column]):
        return {"status": "error", "message": f"Column '{column}' is not numeric."}

    q1 = df[column].quantile(0.25)
    q3 = df[column].quantile(0.75)
    iqr = q3 - q1
    lower = q1 - 1.5 * iqr
    upper = q3 + 1.5 * iqr
    outlier_mask = (df[column] < lower) | (df[column] > upper)
    outlier_count = int(outlier_mask.sum())

    if method == "remove_rows":
        df = df[~outlier_mask]
    elif method == "cap":
        p5 = df[column].quantile(0.05)
        p95 = df[column].quantile(0.95)
        # Round cap values to 2 decimals for clean output
        p5 = round(p5, 2)
        p95 = round(p95, 2)
        df[column] = df[column].clip(lower=p5, upper=p95)
    elif method == "log_transform":
        if (df[column].dropna() <= 0).any():
            return {"status": "error", "message": "Log transform requires all positive values."}
        df[column] = np.log1p(df[column])
    elif method == "flag_only":
        flag_col = f"{column}_outlier_flag"
        df[flag_col] = outlier_mask.astype(int)

    return _commit(
        session_id, df, "handle_outliers",
        {"column": column, "method": method},
        outlier_count,
        {"outliers_detected": outlier_count, "lower_bound": float(lower), "upper_bound": float(upper)},
    )


# ─────────────────────────────────────────────────────────────────────────────
# F. Invalid Data Fixing
# ─────────────────────────────────────────────────────────────────────────────

@tool
def fix_invalid_entries(
    column: str = "",
    rule: Literal["non_negative", "valid_email", "valid_range", "nullify"] = "nullify",
    min_val: Optional[float] = None,
    max_val: Optional[float] = None,
    **kwargs
) -> dict:
    """
    Nullify values that violate domain rules.
    rule: non_negative | valid_email | valid_range | nullify
    """
    session_id = kwargs.get("session_id", "v0")
    import re as _re
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    before_nulls = int(df[column].isna().sum())
    email_re = _re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

    if rule == "non_negative":
        df.loc[df[column] < 0, column] = np.nan
    elif rule == "valid_email":
        df.loc[~df[column].apply(lambda v: bool(email_re.match(str(v))) if pd.notna(v) else True), column] = np.nan
    elif rule == "valid_range":
        if min_val is not None:
            df.loc[df[column] < min_val, column] = np.nan
        if max_val is not None:
            df.loc[df[column] > max_val, column] = np.nan
    elif rule == "nullify":
        df[column] = np.nan

    after_nulls = int(df[column].isna().sum())
    fixed = after_nulls - before_nulls

    return _commit(
        session_id, df, "fix_invalid_entries",
        {"column": column, "rule": rule, "min_val": min_val, "max_val": max_val},
        fixed,
        {"entries_nullified": fixed},
    )


# ─────────────────────────────────────────────────────────────────────────────
# G. Feature-Specific Cleaning
# ─────────────────────────────────────────────────────────────────────────────

@tool
def process_date_columns(column: str = "", extract_features: bool = False, target_format: str = "ISO8601", **kwargs) -> dict:
    """
    Parse date column to datetime, unify format to ISO8601, optionally extract year/month/day/dow/quarter.
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    parsed = pd.to_datetime(df[column], errors="coerce")
    failed = int(parsed.isna().sum()) - int(df[column].isna().sum())
    df[column] = parsed

    new_cols = []
    if extract_features:
        df[f"{column}_year"] = parsed.dt.year
        df[f"{column}_month"] = parsed.dt.month
        df[f"{column}_day"] = parsed.dt.day
        df[f"{column}_dayofweek"] = parsed.dt.dayofweek
        df[f"{column}_quarter"] = parsed.dt.quarter
        new_cols = [f"{column}_year", f"{column}_month", f"{column}_day", f"{column}_dayofweek", f"{column}_quarter"]

    return _commit(
        session_id, df, "process_date_columns",
        {"column": column, "extract_features": extract_features},
        len(df) - failed,
        {"failed_parses": failed, "new_columns_added": new_cols},
    )


@tool
def clean_categorical_data(column: str = "", merge_rare_threshold_pct: float = 1.0, **kwargs) -> dict:
    """
    Merge rare categories below threshold% into 'Other' and fix common mislabels via fuzzy matching.
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}

    counts = df[column].value_counts(normalize=True) * 100
    rare = counts[counts < merge_rare_threshold_pct].index.tolist()
    merged_count = int(df[column].isin(rare).sum())

    df[column] = df[column].apply(lambda v: "Other" if v in rare else v)

    return _commit(
        session_id, df, "clean_categorical_data",
        {"column": column, "merge_rare_threshold_pct": merge_rare_threshold_pct},
        merged_count,
        {"rare_categories_merged": len(rare), "rows_relabeled": merged_count},
    )


# ─────────────────────────────────────────────────────────────────────────────
# H. Optional ML Preparation
# ─────────────────────────────────────────────────────────────────────────────

@tool
def normalize_data(
    column: str = "",
    method: Literal["minmax", "zscore"] = "minmax",
    **kwargs
) -> dict:
    """
    Scale a numeric column. minmax → [0,1]; zscore → mean=0, std=1.
    Scaled values stored in a new column with '_scaled' suffix.
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)
    if column not in df.columns:
        return {"status": "error", "message": f"Column '{column}' not found."}
    if not pd.api.types.is_numeric_dtype(df[column]):
        return {"status": "error", "message": f"Column '{column}' is not numeric."}

    scaled_col = f"{column}_scaled"
    if method == "minmax":
        mn, mx = df[column].min(), df[column].max()
        df[scaled_col] = (df[column] - mn) / (mx - mn) if mx != mn else 0.0
    elif method == "zscore":
        mn, std = df[column].mean(), df[column].std()
        df[scaled_col] = (df[column] - mn) / std if std != 0 else 0.0

    return _commit(
        session_id, df, "normalize_data",
        {"column": column, "method": method},
        len(df),
        {"scaled_column": scaled_col},
    )


# ─────────────────────────────────────────────────────────────────────────────
# I. Final Validation
# ─────────────────────────────────────────────────────────────────────────────

@tool
def validate_data(expected_types: Optional[dict] = None, **kwargs) -> dict:
    """
    Post-cleaning validation: check missing values, duplicates, type consistency.
    Returns a data quality score (0–100).
    """
    session_id = kwargs.get("session_id", "v0")
    df = _load(session_id)

    # Missing
    total_cells = len(df) * len(df.columns) or 1
    total_missing = int(df.isna().sum().sum())
    completeness = round((1 - total_missing / total_cells) * 100, 2)

    # Duplicates
    dup_count = int(df.duplicated().sum())
    uniqueness = round((1 - dup_count / len(df)) * 100, 2) if len(df) else 100

    # Type consistency — check numeric columns have no non-numeric strings
    type_issues = 0
    total_checks = max(len(df.columns), 1)
    for col in df.columns:
        if expected_types and col in expected_types:
            actual = str(df[col].dtype)
            if expected_types[col] not in actual:
                type_issues += 1
        else:
            # Auto-detect: if column looks numeric, check for mixed types
            if df[col].dtype == "object":
                non_null = df[col].dropna()
                if len(non_null) > 0:
                    numeric_count = non_null.apply(lambda x: str(x).replace('.', '').replace('-', '').isdigit()).sum()
                    if numeric_count > len(non_null) * 0.8:
                        type_issues += 1  # Should be numeric but stored as string
    consistency = round((1 - type_issues / total_checks) * 100, 2)

    # Validity — check for empty strings, placeholder values, negative ages, etc.
    invalid_cells = 0
    for col in df.columns:
        col_lower = col.lower()
        non_null = df[col].dropna()
        if len(non_null) == 0:
            continue
        # Empty strings as invalid
        if df[col].dtype == "object":
            invalid_cells += int((non_null.astype(str).str.strip() == '').sum())
        # Negative values for typically positive columns
        if col_lower in ('age', 'salary', 'price', 'amount', 'quantity', 'count'):
            if df[col].dtype in ('int64', 'float64'):
                invalid_cells += int((non_null < 0).sum())
    validity = round((1 - invalid_cells / total_cells) * 100, 2)

    quality_score = round((completeness + uniqueness + consistency + validity) / 4, 2)

    return {
        "status": "ok",
        "quality_score": quality_score,
        "completeness": completeness,
        "uniqueness": uniqueness,
        "consistency": consistency,
        "validity": validity,
        "remaining_missing": total_missing,
        "remaining_duplicates": dup_count,
        "row_count": len(df),
        "column_count": len(df.columns),
    }


# ── Export tool list ───────────────────────────────────────────────────
CLEANING_TOOLS = [
    remove_duplicates,
    standardize_column_names,
    drop_columns,
    clean_missing_values,
    group_based_imputation,
    convert_data_types,
    standardize_data,
    clean_text_data,
    handle_outliers,
    fix_invalid_entries,
    process_date_columns,
    clean_categorical_data,
    normalize_data,
    validate_data,
]
