import os
import asyncio
from pymongo import MongoClient
from langgraph.checkpoint.mongodb import MongoDBSaver

_MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
_DB_NAME = os.getenv("MONGO_DB_NAME", "automated_data_cleaning")

_client = None
_checkpointer = None


async def get_checkpointer() -> MongoDBSaver:
    """Return (and lazily create) the shared MongoDB checkpointer."""
    global _client, _checkpointer
    if _checkpointer is None:
        _client = MongoClient(_MONGO_URI)
        _checkpointer = MongoDBSaver(_client, db_name=_DB_NAME)
    return _checkpointer


def make_config(session_id: str) -> dict:
    """LangGraph thread config for a given session."""
    return {"configurable": {"thread_id": session_id}}

