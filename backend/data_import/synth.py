"""Deterministic RNG helper for the subsystem generator (:mod:`gen_subsystems`).

The import path no longer synthesizes anything — every dashboard field comes from
a subsystem CSV or a derivation. This helper only exists so `gen_subsystems` can
*materialize* those CSVs reproducibly: same seed string → same stream, so
regenerating an export yields identical values.
"""
from __future__ import annotations

import hashlib
import random


def rng(*seed_parts: str) -> random.Random:
    """A stable, process-independent RNG seeded from the given strings.

    Python's built-in ``hash()`` is salted per process, so we derive the seed
    from an MD5 digest to keep generation reproducible across runs.
    """
    digest = hashlib.md5("|".join(seed_parts).encode("utf-8")).digest()
    return random.Random(int.from_bytes(digest[:8], "big"))
