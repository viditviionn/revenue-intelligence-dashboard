"""SQLAlchemy engine, session, and declarative base for the Atlas backend.

The dataset lives in a SQL database created and seeded on first import (see
:mod:`app.seed`). It defaults to a local SQLite file (``atlas.db``) so there's no
setup, but the layer is database-agnostic: set ``DATABASE_URL`` to a Postgres URL
(e.g. **Supabase**) and everything works unchanged, since callers only touch the
query functions in :mod:`app.data`.

    # Supabase (direct connection — grab it from Project → Settings → Database):
    DATABASE_URL=postgresql+psycopg2://postgres:<pw>@db.<ref>.supabase.co:5432/postgres?sslmode=require
"""
from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Default to a file sitting alongside the backend package. Override with
# DATABASE_URL (e.g. a Supabase/Postgres URL) if you outgrow SQLite.
_DB_PATH = Path(__file__).resolve().parent.parent / "atlas.db"
DB_URL = os.getenv("DATABASE_URL", f"sqlite:///{_DB_PATH}")

_is_sqlite = DB_URL.startswith("sqlite")
# check_same_thread=False lets the connection be shared across FastAPI's
# threadpool; it's a SQLite-only arg, so only pass it for SQLite URLs.
_connect_args = {"check_same_thread": False} if _is_sqlite else {}

# pool_pre_ping recycles dead connections — important for a remote DB like
# Supabase where idle sockets get dropped.
engine = create_engine(
    DB_URL, connect_args=_connect_args, pool_pre_ping=not _is_sqlite, future=True
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


class Base(DeclarativeBase):
    """Declarative base shared by every ORM model."""
