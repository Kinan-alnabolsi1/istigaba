"""Tiny synthetic fixture for the Colab smoke run (owner decision Q-10, 2026-12-18).

Template sentences, not realistic data, and never used for training a real model: it only
exercises the data loader, the training loop, checkpoint/resume and export. Same field names
and label vocabulary as the generated ``kept.jsonl`` files.
"""

from __future__ import annotations

import random
from typing import Any

LABELS_TYPE = (
    "fire",
    "gas_leak",
    "collapse",
    "flood",
    "traffic_accident",
    "theft",
    "suspicious_activity",
    "harassment",
    "blackmail",
    "missing_person",
    "medical_emergency",
    "health_hazard",
)
LABELS_SEVERITY = ("low", "medium", "high", "critical")

_PHRASES = {
    "fire": "في حريق",
    "gas_leak": "في ريحة غاز",
    "collapse": "وقع سقف",
    "flood": "المي طايفة",
    "traffic_accident": "صار حادث سيارة",
    "theft": "انسرق محل",
    "suspicious_activity": "في حدا غريب عم يراقب",
    "harassment": "شب عم يتحرش",
    "blackmail": "حدا عم يهدد ويطلب مصاري",
    "missing_person": "ولد ضايع",
    "medical_emergency": "رجال وقع ومغمى عليه",
    "health_hazard": "زبالة متكومة وريحتها مضرة",
    "no_type": "بدي اسأل عن دوام البلدية",
}
_PLACES = ("المزة", "باب توما", "الحمدانية", "جبلة", "دير الزور", "السويداء")


def make_fixture(n: int, seed: int) -> list[dict[str, Any]]:
    rng = random.Random(seed)
    types = [*LABELS_TYPE, "no_type"]
    rows: list[dict[str, Any]] = []
    for i in range(n):
        label = types[i % len(types)]
        severity = "insufficient" if label == "no_type" else rng.choice(LABELS_SEVERITY)
        place = rng.choice(_PLACES) if rng.random() < 0.7 else None
        span = f"ب{place}" if place else None
        text = _PHRASES[label] + (f" {span}" if span else "")
        rows.append(
            {
                "card_id": f"FX-{seed}-{i:04d}",
                "split": "fixture",
                "text": text,
                "type": label,
                "severity": severity,
                "location_span": span,
            }
        )
    return rows
