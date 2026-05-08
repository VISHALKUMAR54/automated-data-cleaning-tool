"""
supervisor_node — deterministic pipeline executor.
Picks the next step from steps_remaining and passes it to the executor.
No LLM call needed — the profiling step already generated the full plan.
"""
from __future__ import annotations
from datetime import datetime

from state import GraphState
from llm import get_active_llm_name


def supervisor_node(state: GraphState) -> GraphState:
    """Pick the next step from the plan. No LLM needed."""
    if not state.get("steps_remaining"):
        # All steps done → go to validation
        return {**state, "status": "running", "current_tool_call": None}

    next_step = state["steps_remaining"][0]
    tool_name = next_step.get("tool_name")
    parameters = next_step.get("parameters", {})

    # Ensure session_id is in parameters
    if "session_id" not in parameters:
        parameters["session_id"] = state["session_id"]

    tool_call = {
        "tool_name": tool_name,
        "parameters": parameters,
        "reason": next_step.get("reason", "Pipeline step"),
        "confidence": next_step.get("confidence", "High"),
    }

    print(f"[supervisor] Next step: {tool_name} | Remaining: {len(state['steps_remaining'])}")

    return {
        **state,
        "current_tool_call": tool_call,
        "retry_count": 0,
        "llm_in_use": get_active_llm_name(),
    }
