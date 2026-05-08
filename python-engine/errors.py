from fastapi import Request
from fastapi.responses import JSONResponse
import traceback


class EngineError(Exception):
    """Base class for human-readable engine errors."""
    def __init__(self, message: str, technical_details: str = None, status_code: int = 400):
        self.message = message
        self.technical_details = technical_details
        self.status_code = status_code
        super().__init__(self.message)


class DataValidationError(EngineError):
    def __init__(self, message: str, technical_details: str = None):
        super().__init__(message, technical_details, status_code=422)


class ToolExecutionError(EngineError):
    def __init__(self, message: str, technical_details: str = None):
        super().__init__(message, technical_details, status_code=500)


def format_error_response(exc: Exception) -> dict:
    if isinstance(exc, EngineError):
        return {
            "error": True,
            "message": exc.message,
            "technical_details": exc.technical_details,
            "type": exc.__class__.__name__
        }
    
    # Generic unhandled exception formatting
    error_msg = str(exc)
    human_message = "An unexpected system error occurred during processing."
    
    # Try to map common pandas/python errors to human readable messages
    if "KeyError" in error_msg:
        human_message = "A required column or data point was missing from the dataset."
    elif "IndexError" in error_msg:
        human_message = "The cleaning step failed because the dataset might be empty or improperly formatted."
    elif "ValueError" in error_msg:
        human_message = "A data value was incompatible with the requested operation (e.g., trying to parse letters as numbers)."
        
    return {
        "error": True,
        "message": human_message,
        "technical_details": error_msg,
        "trace": traceback.format_exc()
    }


async def engine_error_handler(request: Request, exc: Exception):
    """FastAPI exception handler for centralized human-readable errors."""
    status_code = getattr(exc, "status_code", 500)
    return JSONResponse(
        status_code=status_code,
        content=format_error_response(exc)
    )
