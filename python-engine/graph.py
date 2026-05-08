"""
graph.py — defines and compiles the LangGraph StateGraph.
"""
from __future__ import annotations
from typing import Literal

from langgraph.graph import StateGraph, END

from state import GraphState
from nodes.supervisor import supervisor_node
from nodes.human_review import human_review_node
from nodes.executor import tool_executor_node
from checkpointer import get_checkpointer


# ── Inline node functions for non-LLM nodes ───────────────────────────

def intake_node(state: GraphState) -> GraphState:
    """Receives initial state set up by the FastAPI /graph/start endpoint."""
    return {**state, "status": "running"}


def profiling_node(state: GraphState) -> GraphState:
    """Profiling is handled by the /profiling/run endpoint before the graph starts.
    This node simply marks profiling as acknowledged within the graph."""
    return {**state, "status": "running"}


def validation_node(state: GraphState) -> GraphState:
    """Run validate_data tool and update quality_score_after."""
    from tools.cleaning import validate_data

    result = validate_data.func(session_id=state["session_id"])
    if isinstance(result, str):
        import json
        result = json.loads(result)

    return {
        **state,
        "quality_score_after": result.get("quality_score"),
        "last_tool_result": result,
    }


def output_node(state: GraphState) -> GraphState:
    """Mark graph as complete."""
    return {**state, "status": "complete"}


def error_node(state: GraphState) -> GraphState:
    """Terminal error handler."""
    print(f"[error_node] Session {state['session_id']}: {state.get('error_message', 'Unknown error')}")
    return {**state, "status": "error"}


# ── Conditional edge functions ─────────────────────────────────────────

def route_after_supervisor(state: GraphState) -> Literal[
    "tool_executor_node", "human_review_node", "validation_node", "error_node"
]:
    if state["status"] == "error":
        return "error_node"
    if state["status"] == "complete" or not state.get("current_tool_call"):
        return "validation_node"

    call = state["current_tool_call"]
    confidence = call.get("confidence", "High")
    mode = state["user_mode"]

    if mode == "supervised" or confidence == "Low":
        return "human_review_node"
    return "tool_executor_node"


def route_after_human_review(state: GraphState) -> Literal[
    "tool_executor_node", "supervisor_node", "validation_node"
]:
    if state["status"] == "complete":
        return "validation_node"

    user_decision = state.get("user_decision", {})
    if isinstance(user_decision, dict) and "user_decision" in user_decision:
        user_decision = user_decision["user_decision"]

    action = user_decision.get("action", "approve")

    if action == "approve" or action == "override":
        return "tool_executor_node"
    if action == "skip":
        return "supervisor_node"
    return "validation_node"  # finish_now


def route_after_executor(state: GraphState) -> Literal["supervisor_node", "error_node"]:
    if state["status"] == "error":
        return "error_node"
    return "supervisor_node"


# ── Graph builder ─────────────────────────────────────────────────────

def build_graph():
    g = StateGraph(GraphState)

    # Nodes
    g.add_node("intake_node", intake_node)
    g.add_node("profiling_node", profiling_node)
    g.add_node("supervisor_node", supervisor_node)
    g.add_node("tool_executor_node", tool_executor_node)
    g.add_node("human_review_node", human_review_node)
    g.add_node("validation_node", validation_node)
    g.add_node("output_node", output_node)
    g.add_node("error_node", error_node)

    # Entry
    g.set_entry_point("intake_node")

    # Fixed edges
    g.add_edge("intake_node", "profiling_node")
    g.add_edge("profiling_node", "supervisor_node")
    g.add_edge("validation_node", "output_node")
    g.add_edge("output_node", END)
    g.add_edge("error_node", END)

    # Conditional edges
    g.add_conditional_edges("supervisor_node", route_after_supervisor, {
        "tool_executor_node": "tool_executor_node",
        "human_review_node": "human_review_node",
        "validation_node": "validation_node",
        "error_node": "error_node",
    })
    g.add_conditional_edges("human_review_node", route_after_human_review, {
        "tool_executor_node": "tool_executor_node",
        "supervisor_node": "supervisor_node",
        "validation_node": "validation_node",
    })
    g.add_conditional_edges("tool_executor_node", route_after_executor, {
        "supervisor_node": "supervisor_node",
        "error_node": "error_node",
    })

    return g


async def compile_graph():
    checkpointer = await get_checkpointer()
    g = build_graph()
    return g.compile(checkpointer=checkpointer)
