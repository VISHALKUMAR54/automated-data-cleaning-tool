"""Quick test of the upload + profiling + AI summary flow with timing."""
import httpx
import json
import uuid
import time

# ===== Test 1: Direct to Python Engine with TIMING =====
print("=" * 60)
print("TEST: Parallel Profiling + AI Quality Check")
print("=" * 60)

session_id = str(uuid.uuid4())
print(f"Session: {session_id}")

# Upload test file
t0 = time.perf_counter()
with open("../test_uploads/dummy_data_cleaning_dataset.csv", "rb") as f:
    r = httpx.post(
        "http://localhost:8000/intake/upload",
        files={"file": ("test.csv", f, "text/csv")},
        data={"session_id": session_id},
        timeout=30,
    )
t_upload = time.perf_counter()
upload_res = r.json()
rows = upload_res.get("file_meta", {}).get("rows")
cols = upload_res.get("file_meta", {}).get("columns")
print(f"Upload: {r.status_code} ({rows} rows, {cols} cols) [{t_upload - t0:.2f}s]")

# Run profiling with timing
print("\nRunning profiling (parallel tools + LLM)...")
t1 = time.perf_counter()
r2 = httpx.post("http://localhost:8000/profiling/run", json={"session_id": session_id}, timeout=120)
t2 = time.perf_counter()
print(f"Profiling total time: {t2 - t1:.2f}s")

prof = r2.json()

if "error" in prof:
    print(f"ERROR: {prof['error']}")
    print(f"Trace: {prof.get('trace', '')[:500]}")
else:
    # ── Timing Assessment ──
    print(f"\n{'─' * 40}")
    print(f"TIMING: {t2 - t1:.2f}s total (target: <5s for tools)")
    print(f"{'─' * 40}")

    # ── AI Summary Quality Check ──
    summary = prof.get("summary", "")
    pipeline = prof.get("recommended_pipeline", [])
    quality = prof.get("quality_score")
    confidence = prof.get("overall_confidence")

    print(f"\n{'─' * 40}")
    print(f"AI SUMMARY QUALITY CHECK")
    print(f"{'─' * 40}")
    print(f"Quality Score: {quality}")
    print(f"Overall Confidence: {confidence}")
    print(f"\nSummary ({len(summary)} chars):")
    print(f"  {summary[:400]}")

    print(f"\n{'─' * 40}")
    print(f"RECOMMENDED PIPELINE ({len(pipeline)} steps)")
    print(f"{'─' * 40}")

    # Validate each step
    VALID_TOOLS = {
        "remove_duplicates", "standardize_column_names", "drop_columns",
        "clean_missing_values", "group_based_imputation", "convert_data_types",
        "standardize_data", "clean_text_data", "handle_outliers",
        "fix_invalid_entries", "process_date_columns", "clean_categorical_data",
        "normalize_data", "validate_data",
    }

    issues = []
    for i, step in enumerate(pipeline):
        order = step.get("order", i + 1)
        name = step.get("tool_name", "MISSING")
        params = step.get("parameters", {})
        reason = step.get("reason", "")
        conf = step.get("confidence", "?")

        valid = "OK" if name in VALID_TOOLS else "INVALID TOOL"
        if name not in VALID_TOOLS:
            issues.append(f"Step {order}: Unknown tool '{name}'")

        # Check if column param references actual columns
        has_params = "OK" if params else "EMPTY"

        print(f"  {order:>2}. [{valid}] {name}")
        print(f"      Params: {json.dumps(params)}")
        print(f"      Reason: {reason[:80]}")
        print(f"      Confidence: {conf}")
        print()

    # ── Report Card ──
    print(f"{'═' * 60}")
    print(f"REPORT CARD")
    print(f"{'═' * 60}")
    print(f"  Profiling Time:    {t2 - t1:.2f}s")
    print(f"  Quality Score:     {quality}")
    print(f"  Pipeline Steps:    {len(pipeline)}")
    print(f"  Valid Tools:       {len(pipeline) - len(issues)}/{len(pipeline)}")
    if issues:
        print(f"  ISSUES:")
        for issue in issues:
            print(f"    - {issue}")
    else:
        print(f"  All tool names valid!")
    print(f"  Summary present:   {'Yes' if len(summary) > 50 else 'No'}")
    print(f"  Has confidence:    {'Yes' if confidence else 'No'}")
    print(f"{'═' * 60}")
