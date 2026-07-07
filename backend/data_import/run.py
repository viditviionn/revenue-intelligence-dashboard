"""CLI entry point for importing a dataset into atlas.db.

    python -m data_import.run --source maven                # top 60 open deals
    python -m data_import.run --source maven --deals-limit 0 # all open deals
    python -m data_import.run --source ghl                   # once creds are set

Run from the ``backend/`` directory (so ``app`` and ``data_import`` are importable).
"""
from __future__ import annotations

import argparse
import importlib

from app import data  # noqa: F401 — imports TODAY and triggers init_db
from . import loader

_SOURCES = {"maven": "data_import.source_maven", "ghl": "data_import.source_ghl"}


def main() -> None:
    parser = argparse.ArgumentParser(description="Import CRM data into atlas.db")
    parser.add_argument("--source", choices=_SOURCES, default="maven")
    parser.add_argument("--deals-limit", type=int, default=60,
                        help="Max open deals to import (0 = all). Default 60.")
    args = parser.parse_args()

    module = importlib.import_module(_SOURCES[args.source])
    accounts, deals, stats = module.load(data.TODAY, deals_limit=args.deals_limit)

    loader.replace_accounts_and_deals(accounts, deals)
    kpis = loader.recompute_kpis(stats.get("kpis"))
    v, d = kpis["values"], kpis["deltas"]

    def _delta(key: str) -> str:
        return f"  ({d[key]*100:+.1f}% vs last quarter)" if key in d else ""

    print(f"Imported from '{args.source}':")
    print(f"  accounts:           {stats['accounts']}")
    print(f"  open opportunities: {stats['open_opportunities']}")
    print(f"  deals imported:     {stats['deals_imported']}"
          + ("  (capped — raise --deals-limit for more)" if stats.get("deals_capped") else ""))
    period = stats.get("kpis", {}).get("period")
    print(f"  KPIs recomputed{f' (deltas {period})' if period else ''}:")
    print(f"    ARR              ${v['arr']:,.0f}{_delta('arr')}")
    print(f"    Active Accounts  {int(v['active_accounts'])}{_delta('active_accounts')}")
    print(f"    NRR              {v['nrr']*100:.1f}%{_delta('nrr')}")
    print(f"    Gross Churn      {v['gross_churn']*100:.1f}%{_delta('gross_churn')}")


if __name__ == "__main__":
    main()
