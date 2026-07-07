"""Pluggable dataset importers for the Atlas backend.

Each ``source_*`` module reads an external CRM-shaped dataset and yields rows in
the project's normalized Account/Deal shape; :mod:`loader` writes them into
``atlas.db``. Swapping the data source (Maven CSVs today, a live CRM later) is a
matter of adding one ``source_*`` module — the risk model, API, and frontend are
untouched because everything still reads through ``app.data``.

Run: ``python -m data_import.run --source maven``
"""
