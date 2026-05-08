"""
human_review_node — pauses graph execution for user approval.
LangGraph's interrupt mechanism saves the state to the checkpointer;
the FastAPI endpoint returns a 202 to Node.js, which pushes the
pending step to the React frontend via WebSocket.
"""
from __future__ import annotations

from langgraph.types import interrupt

from state import GraphState


def human_review_node(state: GraphState) -> GraphState:
    """
    Interrupt graph execution and wait for the user decision.
    The interrupt value is the pending step, which is surfaced to the UI.
    The graph resumes when /graph/resume is called with the user's decision.
    """
    pending_step = state.get("current_tool_call", {})

    # This call pauses execution and returns the pending_step payload to the caller.
    # LangGraph checkpoints state automatically before returning.
    user_decision = interrupt({
        "pending_step": pending_step,
        "status": "waiting_for_human",
        "session_id": state["session_id"],
    })

    # When resumed, user_decision contains the value passed to graph.astream()
    if isinstance(user_decision, dict) and "user_decision" in user_decision:
        user_decision = user_decision["user_decision"]

    action = user_decision.get("action", "approve")
    overrides = user_decision.get("overrides", {})

    if action == "skip":
        # Remove only the FIRST matching step from remaining (not all with the same tool_name)
        remaining = list(state["steps_remaining"])
        tool_name = pending_step.get("tool_name")
        for i, s in enumerate(remaining):
            if s.get("tool_name") == tool_name:
                remaining.pop(i)
                break
        return {
            **state,
            "current_tool_call": None,
            "steps_remaining": remaining,
            "status": "running",
            "user_decision": user_decision,
        }

    if action == "finish_now":
        return {**state, "status": "complete", "current_tool_call": None, "user_decision": user_decision}

    # approve or override — apply parameter overrides if any
    final_call = {**pending_step}
    if overrides:
        final_call["parameters"] = {**final_call.get("parameters", {}), **overrides}

    return {
        **state,
        "current_tool_call": final_call,
        "status": "running",
        "user_decision": user_decision,
    }
