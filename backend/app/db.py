"""SQLAlchemy engine, session, and declarative base for the Atlas backend.

The dataset now lives in a local SQLite file (``atlas.db`` next to the backend
package) instead of Python constants. The schema and seed are created on first
import; see :mod:`app.seed`. Everything else in the app reads through the query
functions in :mod:`app.data`, so callers never touch the ORM directly.
"""
from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Default to a file sitting alongside the backend package. Override with
# DATABASE_URL (e.g. a Postgres URL) if you outgrow SQLite.
_DB_PATH = Path(__file__).resolve().parent.parent / "atlas.db"
DB_URL = os.getenv("DATABASE_URL", f"sqlite:///{_DB_PATH}")

# check_same_thread=False lets the connection be shared across FastAPI's
# threadpool; it's a SQLite-only arg, so only pass it for SQLite URLs.
_connect_args = {"check_same_thread": False} if DB_URL.startswith("sqlite") else {}

engine = create_engine(DB_URL, connect_args=_connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


class Base(DeclarativeBase):
    """Declarative base shared by every ORM model."""
