from typing import TypedDict, Optional, Literal, Any
from datetime import datetime


class CleaningStep(TypedDict):
    tool_name: str
    parameters: dict[str, Any]
    reason: str
    confidence: Literal["High", "Medium", "Low"]
    order: int


class StepResult(TypedDict):
    tool_name: str
    parameters: dict[str, Any]
    result: dict[str, Any]
    timestamp: str
    rows_affected: int


class GraphState(TypedDict):
    # ── Session ───────────────────────────────────────────────────────
    session_id: str
    dataset_path: str
    dataset_version: int

    # ── Profiling ─────────────────────────────────────────────────────
    profiling_report: dict[str, Any]
    cleaning_plan: list[CleaningStep]

    # ── Execution tracking ────────────────────────────────────────────
    steps_completed: list[StepResult]
    steps_remaining: list[CleaningStep]
    current_tool_call: Optional[dict[str, Any]]
    last_tool_result: Optional[dict[str, Any]]

    # ── User & mode ───────────────────────────────────────────────────
    user_mode: Literal["supervised", "automated"]
    user_decision: Optional[dict[str, Any]]  # injected on resume

    # ── LLM message history ───────────────────────────────────────────
    agent_messages: list[dict[str, Any]]

    # ── Quality scores ────────────────────────────────────────────────
    quality_score_before: float
    quality_score_after: Optional[float]

    # ── LLM failover ─────────────────────────────────────────────────
    llm_in_use: Literal["gemini", "grok"]
    error_count: int
    llm_failure_timestamps: list[str]

    # ── Graph lifecycle ───────────────────────────────────────────────
    status: Literal["running", "waiting_for_human", "complete", "error"]
    error_message: Optional[str]
    retry_count: int
