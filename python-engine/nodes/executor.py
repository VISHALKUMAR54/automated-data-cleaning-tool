"""
tool_executor_node — executes the tool call decided by supervisor_node.
Uses LangChain's ToolNode pattern with manual dispatch for retry handling.
"""
from __future__ import annotations
import json
from datetime import datetime

from state import GraphState
from tools.cleaning import CLEANING_TOOLS

# Build a name → callable map
_TOOL_MAP = {t.name: t for t in CLEANING_TOOLS}

MAX_TOOL_RETRIES = 2


def tool_executor_node(state: GraphState) -> GraphState:
    """Execute the current_tool_call and update state with the result."""
    call = state.get("current_tool_call")
    if not call:
        return {**state, "status": "error", "error_message": "tool_executor_node: no tool call in state."}

    tool_name = call.get("tool_name")
    parameters = call.get("parameters", {})
    session_id = state["session_id"]

    tool_fn = _TOOL_MAP.get(tool_name)
    if not tool_fn:
        return {
            **state,
            "status": "error",
            "error_message": f"Unknown tool: {tool_name}. Available: {list(_TOOL_MAP.keys())}",
        }

    last_error = None
    for attempt in range(MAX_TOOL_RETRIES + 1):
        try:
            # Call the underlying function directly because LangChain's @tool
            # with **kwargs does not pass invoke() args through properly.
            # Remove session_id from parameters to avoid duplicate kwarg.
            tool_params = {k: v for k, v in parameters.items() if k != "session_id"}
            result = tool_fn.func(session_id=session_id, **tool_params)

            if isinstance(result, str):
                result = json.loads(result)

            # If the tool itself returned an error (e.g., column not found), skip gracefully
            if result.get("status") == "error":
                print(f"[tool_executor_node] Tool {tool_name} returned error: {result.get('message')}")
                # Remove only the FIRST matching step from remaining and move on
                remaining = list(state["steps_remaining"])
                for i, s in enumerate(remaining):
                    if s.get("tool_name") == tool_name:
                        remaining.pop(i)
                        break

                return {
                    **state,
                    "steps_remaining": remaining,
                    "last_tool_result": result,
                    "current_tool_call": None,
                    "status": "running",
                    "retry_count": 0,
                }

            # Build a completed step record
            step_record = {
                "tool_name": tool_name,
                "parameters": parameters,
                "result": result,
                "timestamp": datetime.utcnow().isoformat(),
                "rows_affected": result.get("rows_affected", 0),
            }

            # Update remaining steps — remove only the FIRST matching step
            # (there may be multiple steps with the same tool_name, e.g., clean_missing_values for different columns)
            remaining = list(state["steps_remaining"])
            for i, s in enumerate(remaining):
                if s.get("tool_name") == tool_name:
                    remaining.pop(i)
                    break

            # After standardize_column_names, update column references in remaining steps
            if tool_name == "standardize_column_names":
                renames = result.get("renames", {})
                if renames:
                    for step in remaining:
                        params = step.get("parameters", {})
                        if "column" in params and params["column"] in renames:
                            params["column"] = renames[params["column"]]
                        if "columns" in params and isinstance(params["columns"], list):
                            params["columns"] = [renames.get(c, c) for c in params["columns"]]

            return {
                **state,
                "steps_completed": state["steps_completed"] + [step_record],
                "steps_remaining": remaining,
                "last_tool_result": result,
                "current_tool_call": None,
                "dataset_version": result.get("new_version", state["dataset_version"]),
                "status": "running",
                "retry_count": 0,
            }

        except Exception as e:
            last_error = str(e)
            print(f"[tool_executor_node] Attempt {attempt + 1} failed for {tool_name}: {e}")

    # All retries exhausted — skip this step gracefully instead of crashing the pipeline
    print(f"[tool_executor_node] Skipping '{tool_name}' after {MAX_TOOL_RETRIES + 1} failures: {last_error}")
    remaining = list(state["steps_remaining"])
    for i, s in enumerate(remaining):
        if s.get("tool_name") == tool_name:
            remaining.pop(i)
            break

    return {
        **state,
        "steps_remaining": remaining,
        "last_tool_result": {"status": "skipped", "message": f"Tool failed: {last_error}"},
        "current_tool_call": None,
        "status": "running",
        "retry_count": 0,
    }
