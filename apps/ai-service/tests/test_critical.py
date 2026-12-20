"""FR-016 / NFR-005: critical suggestions keep their own calibrated confidence."""

import json
import math
from dataclasses import replace
from pathlib import Path

import pytest

from app.api.routes.extract import _response
from app.services.incident_onnx import decode
from app.services.interfaces import Thresholds
from app.services.registry import RegistryError, load_manifest
from tests.fakes import FakeExtractor
from tests.test_windowing_and_registry import _model_dir


class CriticalExtractor(FakeExtractor):
    @property
    def thresholds(self) -> Thresholds:
        return Thresholds(0.45, 0.50, critical=0.30)


def test_fr016_critical_uses_own_probability_and_preserves_legacy_behavior() -> None:
    result = decode(
        "x", "dev", (1, 1), ([[6.0] + [0.0] * 12], [[0, 0, math.log(6), math.log(4)]]), []
    )
    assert result.critical_runner_up_confidence == pytest.approx(4 / 12)
    assert _response(result, FakeExtractor()).severity.label == "high"
    response = _response(result, CriticalExtractor())
    assert response.severity.label == "critical"
    assert response.severity.confidence == pytest.approx(4 / 12)
    assert response.type == _response(result, FakeExtractor()).type


def test_fr016_critical_boundary_and_abstention() -> None:
    engine = CriticalExtractor()
    raw = engine.extract("حريق دخان")
    at = replace(raw, critical_runner_up_confidence=0.3)
    assert _response(at, engine).severity.label == "critical"
    assert (
        _response(replace(at, critical_runner_up_confidence=0.299), engine).severity.label == "high"
    )
    assert _response(replace(at, severity="medium"), engine).severity.label == "medium"
    assert _response(replace(at, type_confidence=0.3), engine).severity.label == "high"
    assert _response(replace(at, severity=None, type_slug=None), engine).severity.label is None
    low = replace(at, severity_confidence=0.4, critical_runner_up_confidence=0.28)
    assert _response(low, engine).severity.label is None
    assert (
        _response(replace(low, critical_runner_up_confidence=0.35), engine).severity.label is None
    )
    uncertain = replace(
        at, severity="critical", severity_confidence=0.4, critical_runner_up_confidence=None
    )
    assert _response(uncertain, engine).severity.label is None


def test_nfr005_critical_must_beat_both_lower_levels() -> None:
    logits = [math.log(v) for v in [1, 20, 60, 19]]
    result = decode("x", "dev", (1, 1), ([[6.0] + [0.0] * 12], [logits]), [])
    assert result.severity_suggestion(Thresholds(0.45, 0.50, critical=0.18))[0] == "high"


@pytest.mark.parametrize("invalid", [True, 0, -0.1, 0.51, "0.4", float("nan")])
def test_nfr005_invalid_critical_threshold_fails_closed(tmp_path: Path, invalid: object) -> None:
    folder = _model_dir(tmp_path)
    path = folder / "manifest.json"
    obj = json.loads(path.read_text())
    obj["thresholds"].update(severity=0.5, critical=invalid)
    path.write_text(json.dumps(obj))
    with pytest.raises(RegistryError, match="critical"):
        load_manifest(folder)
