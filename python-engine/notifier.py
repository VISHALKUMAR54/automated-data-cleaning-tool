"""
notifier.py — Sends real-time events back to the Node.js backend via HTTP.
The backend then broadcasts these to the frontend via WebSocket.
"""
import os
import httpx

# Inject Windows system certificate store
try:
    import truststore
    truststore.inject_into_ssl()
except Exception:
    pass

BACKEND_URL = os.getenv("BACKEND_CALLBACK_URL", "http://localhost:4000")

_client = httpx.Client(timeout=5, base_url=BACKEND_URL)


def notify(session_id: str, event_type: str, payload: dict = {}):
    """Fire-and-forget notification to the Node.js backend."""
    try:
        _client.post("/api/internal/ws-broadcast", json={
            "sessionId": session_id,
            "type": event_type,
            **payload,
        })
    except Exception as e:
        print(f"[notifier] Failed to send {event_type}: {e}")


def notify_step_pending(session_id: str, step: dict):
    notify(session_id, "step_pending", {"step": step})


def notify_step_complete(session_id: str, step: dict, result: dict):
    notify(session_id, "step_complete", {
        "step": step,
        "result": {
            "status": result.get("status", "ok"),
            "rows_affected": result.get("rows_affected", 0),
            "message": result.get("message", ""),
            "new_version": result.get("new_version"),
        }
    })


def notify_status(session_id: str, status: str, **kwargs):
    notify(session_id, "graph_status", {"status": status, **kwargs})


def notify_error(session_id: str, message: str):
    notify(session_id, "error", {"message": message})


def notify_waiting_for_human(session_id: str, pending_step: dict):
    notify(session_id, "graph_status", {
        "status": "waiting_for_human",
        "current_tool_call": pending_step,
    })


def notify_complete(session_id: str, quality_score_after: float = None):
    notify(session_id, "graph_status", {
        "status": "complete",
        "quality_score_after": quality_score_after,
    })
