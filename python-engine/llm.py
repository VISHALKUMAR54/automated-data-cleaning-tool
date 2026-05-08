"""
llm.py — Multi-model LLM management with automatic failover.
Primary: Gemini (higher rate limits)
Fallback: Groq/Llama (lower latency but strict 6000 TPM)
"""

import os
import time

# Inject Windows system certificate store before any HTTPS calls
try:
    import truststore
    truststore.inject_into_ssl()
except Exception:
    pass

from dotenv import load_dotenv

load_dotenv()

try:
    from langchain_google_genai import ChatGoogleGenerativeAI
except Exception:
    ChatGoogleGenerativeAI = None

try:
    from langchain_groq import ChatGroq
except Exception:
    ChatGroq = None


class _FallbackLLM:
    """Stub LLM used when no real provider is configured."""
    def __init__(self, name="fallback"):
        self.name = name

    def invoke(self, messages):
        return type("R", (), {"content": '{"summary":"Basic summary (fallback).","recommended_pipeline":[]}'})()

    def bind_tools(self, tools, **kwargs):
        return self


# ── Configuration ──────────────────────────────────────────────────────
MAX_FAILURES = int(os.getenv("LLM_MAX_FAILURES", "3"))
FALLBACK_WINDOW_S = int(os.getenv("LLM_FALLBACK_WINDOW_SECONDS", "30"))
SWITCHBACK_INTERVAL = int(os.getenv("LLM_SWITCHBACK_INTERVAL_SECONDS", "300"))

# Model names from env — not hardcoded
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")

# ── Initialize LLM instances ──────────────────────────────────────────
_gemini = None
_grok = None

try:
    if ChatGoogleGenerativeAI is not None and os.getenv("GEMINI_API_KEY"):
        _gemini = ChatGoogleGenerativeAI(
            model=GEMINI_MODEL,
            google_api_key=os.getenv("GEMINI_API_KEY"),
            temperature=0.1,
            max_tokens=4096,
        )
        print(f"[LLM] Gemini initialized: {GEMINI_MODEL}")
except Exception as e:
    print(f"[LLM] Failed to init Gemini: {e}")
    _gemini = None

try:
    if ChatGroq is not None and os.getenv("GROQ_API_KEY"):
        _grok = ChatGroq(
            model=GROQ_MODEL,
            api_key=os.getenv("GROQ_API_KEY"),
            temperature=0.1,
            max_tokens=4096,
        )
        print(f"[LLM] Groq initialized: {GROQ_MODEL}")
except Exception as e:
    print(f"[LLM] Failed to init Groq: {e}")
    _grok = None

if _gemini is None:
    print("[LLM] WARNING: Gemini not available, using fallback stub")
    _gemini = _FallbackLLM(name="gemini-fallback")
if _grok is None:
    print("[LLM] WARNING: Groq not available, using fallback stub")
    _grok = _FallbackLLM(name="groq-fallback")


# ── Runtime state ──────────────────────────────────────────────────────
# Primary LLM from env (default: gemini). Set LLM_PRIMARY=grok when Gemini quota is exhausted.
_active_llm: str = os.getenv("LLM_PRIMARY", "gemini")
_failure_timestamps: list[float] = []
_last_fallback_time: float = 0.0


def get_active_llm():
    _maybe_switchback()
    return _gemini if _active_llm == "gemini" else _grok


def get_active_llm_name() -> str:
    _maybe_switchback()
    return _active_llm


def record_failure(session_id: str = "") -> str:
    global _active_llm, _failure_timestamps, _last_fallback_time

    now = time.time()
    _failure_timestamps = [t for t in _failure_timestamps if now - t < FALLBACK_WINDOW_S]
    _failure_timestamps.append(now)

    if _active_llm == "gemini" and len(_failure_timestamps) >= MAX_FAILURES:
        _active_llm = "grok"
        _last_fallback_time = now
        _failure_timestamps = []
        print(f"[LLM] Switching to Grok (session={session_id})")
    elif _active_llm == "grok" and len(_failure_timestamps) >= MAX_FAILURES:
        _active_llm = "gemini"
        _last_fallback_time = now
        _failure_timestamps = []
        print(f"[LLM] Switching to Gemini (session={session_id})")

    return _active_llm


def record_success():
    global _failure_timestamps
    _failure_timestamps = []


def _maybe_switchback():
    global _active_llm, _last_fallback_time
    # Don't switch back if LLM_PRIMARY is explicitly set to grok
    _primary = os.getenv("LLM_PRIMARY", "gemini")
    if _primary == "grok":
        return
    if _active_llm == "grok" and time.time() - _last_fallback_time > SWITCHBACK_INTERVAL:
        print("[LLM] Switchback interval reached. Attempting Gemini again.")
        _active_llm = "gemini"


def get_llm_with_tools(tools: list):
    llm = get_active_llm()
    # Force single tool call for Groq to prevent rate limits and 400 invalid generation errors.
    if _active_llm == "grok":
        try:
            return llm.bind_tools(tools, parallel_tool_calls=False)
        except Exception:
            return llm.bind_tools(tools)
    else:
        return llm.bind_tools(tools)


def invoke_llm(messages, is_json=False):
    """
    Wrapper around LLM invoke with automatic failover.
    Handles rate limits (429), model errors, and provides graceful fallbacks.
    """
    global _active_llm, _last_fallback_time, _failure_timestamps

    attempts = 0
    max_attempts = 3  # Try primary, secondary, and one more retry

    while attempts < max_attempts:
        llm = get_active_llm()
        current_model = _active_llm
        try:
            response = llm.invoke(messages)
            record_success()
            return response
        except Exception as e:
            err_str = str(e).lower()
            print(f"[LLM] Error invoking {current_model}: {e}")
            if "429" in err_str or "resource_exhausted" in err_str or "quota" in err_str or "rate_limit" in err_str:
                # Force immediate switch on rate limit and lock the switchback timer
                _active_llm = "grok" if current_model == "gemini" else "gemini"
                _last_fallback_time = time.time()  # Prevent immediate switchback
                _failure_timestamps = []
                print(f"[LLM] Rate limit hit. Forcing switch to {_active_llm}")
            elif "404" in err_str or "not_found" in err_str:
                # Model doesn't exist — switch immediately
                _active_llm = "grok" if current_model == "gemini" else "gemini"
                _last_fallback_time = time.time()
                print(f"[LLM] Model not found. Forcing switch to {_active_llm}")
            else:
                record_failure()
            attempts += 1

    # Both models failed — return a graceful fallback
    print("[LLM] All models failed. Returning graceful fallback.")
    if is_json:
        fallback_content = (
            '{"summary": "AI analysis is temporarily unavailable. '
            'Please review the profiling data manually.", '
            '"overall_confidence": "N/A", "recommended_pipeline": []}'
        )
    else:
        fallback_content = "AI is temporarily unavailable. Please try again shortly."
    return type("R", (), {"content": fallback_content})()
