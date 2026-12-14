"""S8 A3: POST /extract and POST /transcribe with fakes (plan S8.md §3.1, §3.8; FR-013..FR-018).

No ML dependency: the routes run against test doubles from tests/fakes.py.
"""

import asyncio
import io
import json
import logging
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_extract_slots, get_extractor, get_transcribe_slots, get_transcriber
from app.core.config import Settings, get_settings
from app.core.logging import AllowlistJsonFormatter
from app.main import create_app, default_routers
from app.services.interfaces import InferenceError
from app.services.slots import InferenceSlots
from app.services.unavailable import UnavailableExtractor, UnavailableTranscriber
from tests.conftest import TEST_KEY
from tests.fakes import NLP_VERSION, STT_VERSION, FakeExtractor, FakeTranscriber, decode_error

KEY = {"X-Internal-Key": TEST_KEY, "X-Request-Id": "req-s8-a3-0001"}
MARKER = "S8-PRIVATE-MARKER"


class Harness:
    def __init__(self, tmp_path: Path) -> None:
        self.audio_dir = tmp_path / "audio"
        self.settings = Settings(
            internal_key=TEST_KEY,
            stt_enabled=True,
            extraction_enabled=True,
            audio_tmp_dir=self.audio_dir,
            max_extract_windows=48,
        )
        self.transcriber = FakeTranscriber()
        self.extractor = FakeExtractor()
        self.extract_slots = InferenceSlots(limit=4, queue=0)
        self.transcribe_slots = InferenceSlots(limit=1, queue=0)

    def client(self) -> TestClient:
        app = create_app(protected_routers=default_routers())
        app.dependency_overrides[get_settings] = lambda: self.settings
        app.dependency_overrides[get_transcriber] = lambda: self.transcriber
        app.dependency_overrides[get_extractor] = lambda: self.extractor
        app.dependency_overrides[get_extract_slots] = lambda: self.extract_slots
        app.dependency_overrides[get_transcribe_slots] = lambda: self.transcribe_slots
        return TestClient(app)

    def audio_files_left(self) -> list[Path]:
        return list(self.audio_dir.iterdir()) if self.audio_dir.exists() else []


@pytest.fixture
def h(tmp_path: Path) -> Harness:
    return Harness(tmp_path)


@pytest.fixture
def client(h: Harness) -> Iterator[TestClient]:
    with h.client() as test_client:
        yield test_client


def _audio(data: bytes = b"RIFF....WAVEfake") -> dict[str, tuple[str, io.BytesIO, str]]:
    return {"audio": ("voice.m4a", io.BytesIO(data), "audio/mp4")}


# ---- /extract ------------------------------------------------------------------------------------


def test_fr015_extract_returns_labels_confidences_location_and_nlp_model_version(
    client: TestClient,
) -> None:
    response = client.post("/extract", json={"text": "في حريق دخان بالمزة"}, headers=KEY)

    assert response.status_code == 200
    assert response.json() == {
        "type": {"label": "fire", "confidence": 0.92},
        "severity": {"label": "high", "confidence": 0.7},
        "location_text": "المزة",
        "nlp_model_version": NLP_VERSION,
    }


def test_fr015_extract_returns_no_description(client: TestClient) -> None:
    body = client.post("/extract", json={"text": "حريق"}, headers=KEY).json()

    assert set(body) == {"type", "severity", "location_text", "nlp_model_version"}
    assert "description" not in json.dumps(body)


def test_fr015_h5_low_confidence_returns_null_type_and_severity(h: Harness) -> None:
    h.extractor.type_threshold = 0.95
    h.extractor.severity_threshold = 0.95
    with h.client() as client:
        body = client.post("/extract", json={"text": "حريق دخان"}, headers=KEY).json()

    assert body["type"] == {"label": None, "confidence": 0.92}
    assert body["severity"] == {"label": None, "confidence": 0.7}


def test_fr015_l6_location_span_over_255_characters_is_null(h: Harness) -> None:
    h.extractor.location = "م" * 256
    with h.client() as client:
        assert (
            client.post("/extract", json={"text": "حريق"}, headers=KEY).json()["location_text"]
            is None
        )


def test_fr015_location_output_is_text_only(client: TestClient) -> None:
    body = client.post("/extract", json={"text": "حريق بالمزة"}, headers=KEY).json()

    assert isinstance(body["location_text"], str)
    for key in ("latitude", "longitude", "location", "coordinates", "geometry"):
        assert key not in body


def test_fr015_long_input_is_windowed_and_never_truncated(h: Harness, client: TestClient) -> None:
    tokens = [f"w{i}" for i in range(40)]

    assert client.post("/extract", json={"text": " ".join(tokens)}, headers=KEY).status_code == 200
    covered = {token for window in h.extractor.seen_windows for token in window}
    assert covered == set(tokens)


def test_fr015_last_sentence_can_change_prediction(client: TestClient) -> None:
    filler = " ".join(f"w{i}" for i in range(120))

    before = client.post("/extract", json={"text": filler}, headers=KEY).json()
    after = client.post("/extract", json={"text": f"{filler} حريق"}, headers=KEY).json()

    assert before["type"]["label"] is None
    assert after["type"]["label"] == "fire"


def test_fr015_more_than_48_windows_is_rejected_before_inference(
    h: Harness, client: TestClient
) -> None:
    # window 4, stride 3: 148 tokens make exactly 49 windows, 145 tokens make 48.
    too_long = client.post("/extract", json={"text": " ".join(["w"] * 148)}, headers=KEY)
    at_limit = client.post("/extract", json={"text": " ".join(["w"] * 145)}, headers=KEY)

    assert too_long.status_code == 422
    assert too_long.json()["code"] == "input_too_long"
    assert at_limit.status_code == 200
    assert h.extractor.extract_calls == 1


def test_fr014_fr015_disabled_gate_returns_503_ai_disabled_without_inference(
    h: Harness,
) -> None:
    h.settings = h.settings.model_copy(update={"extraction_enabled": False, "stt_enabled": False})
    with h.client() as client:
        extract = client.post("/extract", json={"text": "حريق"}, headers=KEY)
        transcribe = client.post("/transcribe", files=_audio(), headers=KEY)

    assert (extract.status_code, extract.json()["code"]) == (503, "ai_disabled")
    assert (transcribe.status_code, transcribe.json()["code"]) == (503, "ai_disabled")
    assert h.extractor.extract_calls == 0
    assert h.transcriber.seen_paths == []
    assert h.audio_files_left() == []


def test_busy_returns_503_busy_without_inference(h: Harness) -> None:
    h.extract_slots = InferenceSlots(limit=0, queue=0)
    h.transcribe_slots = InferenceSlots(limit=0, queue=0)
    with h.client() as client:
        extract = client.post("/extract", json={"text": "حريق"}, headers=KEY)
        transcribe = client.post("/transcribe", files=_audio(), headers=KEY)

    assert (extract.status_code, extract.json()["code"]) == (503, "busy")
    assert (transcribe.status_code, transcribe.json()["code"]) == (503, "busy")
    assert h.extractor.extract_calls == 0
    assert h.transcriber.seen_paths == []
    assert h.audio_files_left() == []


def test_l4_slots_admit_up_to_limit_plus_queue_and_refuse_the_rest() -> None:
    async def scenario() -> list[str]:
        slots = InferenceSlots(limit=1, queue=1)
        results: list[str] = []
        release = asyncio.Event()

        async def worker(name: str) -> None:
            try:
                async with slots.admit():
                    results.append(f"{name}:in")
                    await release.wait()
            except Exception as error:
                results.append(f"{name}:{type(error).__name__}")

        tasks = [asyncio.create_task(worker(n)) for n in ("a", "b", "c")]
        await asyncio.sleep(0.01)
        release.set()
        await asyncio.gather(*tasks)
        return results

    results = asyncio.run(scenario())

    assert "a:in" in results
    assert "b:in" in results  # queued, then admitted
    assert "c:BusyError" in results


def test_fr015_model_not_loaded_without_inference(h: Harness) -> None:
    with h.client() as client:
        client.app.dependency_overrides[get_extractor] = UnavailableExtractor  # type: ignore[attr-defined]
        client.app.dependency_overrides[get_transcriber] = UnavailableTranscriber  # type: ignore[attr-defined]
        extract = client.post("/extract", json={"text": "حريق"}, headers=KEY)
        transcribe = client.post("/transcribe", files=_audio(), headers=KEY)

    assert (extract.status_code, extract.json()["code"]) == (503, "model_not_loaded")
    assert (transcribe.status_code, transcribe.json()["code"]) == (503, "model_not_loaded")
    assert h.audio_files_left() == []


def test_fr015_inference_failure_is_503_inference_failed(h: Harness) -> None:
    h.extractor.error = InferenceError("boom")
    with h.client() as client:
        response = client.post("/extract", json={"text": "حريق"}, headers=KEY)

    assert (response.status_code, response.json()["code"]) == (503, "inference_failed")


def test_fr018_nfr014_extract_rejects_extra_fields(client: TestClient) -> None:
    for body in ({"text": "حريق", "user_id": "u-1"}, {"text": "حريق", "report_id": "r"}, {}):
        response = client.post("/extract", json=body, headers=KEY)
        assert (response.status_code, response.json()["code"]) == (400, "malformed_request")


def test_fr018_extract_rejects_an_oversized_body_before_parsing(h: Harness) -> None:
    h.settings = h.settings.model_copy(update={"max_extract_body_bytes": 64})
    with h.client() as client:
        response = client.post("/extract", json={"text": "ح" * 100}, headers=KEY)

    assert (response.status_code, response.json()["code"]) == (413, "payload_too_large")
    assert h.extractor.extract_calls == 0


def test_internal_key_required_on_extract_and_transcribe(client: TestClient, h: Harness) -> None:
    extract = client.post("/extract", json={"text": "حريق"}, headers={"X-Internal-Key": "wrong"})
    transcribe = client.post("/transcribe", files=_audio(), headers={})

    assert extract.status_code == 401
    assert transcribe.status_code == 401
    assert h.extractor.extract_calls == 0
    assert h.transcriber.seen_paths == []
    assert h.audio_files_left() == []


# ---- /transcribe ---------------------------------------------------------------------------------


def test_fr014_transcribe_returns_raw_text_and_stt_model_version(
    h: Harness, client: TestClient
) -> None:
    h.transcriber.text = "  في حريق   بالمزة  "
    response = client.post("/transcribe", files=_audio(b"AUDIO-BYTES"), headers=KEY)

    assert response.status_code == 200
    assert response.json() == {"text": "  في حريق   بالمزة  ", "stt_model_version": STT_VERSION}
    assert h.transcriber.seen_bytes == [b"AUDIO-BYTES"]


def test_fr014_no_speech_is_422_no_speech(h: Harness, client: TestClient) -> None:
    h.transcriber.text = "   "
    response = client.post("/transcribe", files=_audio(), headers=KEY)

    assert (response.status_code, response.json()["code"]) == (422, "no_speech")


def test_fr018_nfr014_transcribe_rejects_extra_form_fields(h: Harness, client: TestClient) -> None:
    with_field = client.post("/transcribe", files=_audio(), data={"user_id": "u-1"}, headers=KEY)
    two_files = client.post(
        "/transcribe",
        files=[
            ("audio", ("a.m4a", io.BytesIO(b"a"), "audio/mp4")),
            ("audio", ("b.m4a", io.BytesIO(b"b"), "audio/mp4")),
        ],
        headers=KEY,
    )
    wrong_name = client.post(
        "/transcribe", files={"file": ("a.m4a", io.BytesIO(b"a"), "audio/mp4")}, headers=KEY
    )

    for response in (with_field, two_files, wrong_name):
        assert (response.status_code, response.json()["code"]) == (400, "malformed_request")
    assert h.transcriber.seen_paths == []
    assert h.audio_files_left() == []


def test_fr018_transcribe_rejects_audio_over_the_byte_cap(h: Harness) -> None:
    h.settings = h.settings.model_copy(update={"max_audio_bytes": 10})
    with h.client() as client:
        response = client.post("/transcribe", files=_audio(b"x" * 11), headers=KEY)

    assert (response.status_code, response.json()["code"]) == (413, "payload_too_large")
    assert h.transcriber.seen_paths == []
    assert h.audio_files_left() == []


@pytest.mark.parametrize(
    ("case", "error", "text", "expected"),
    [
        ("success", None, "حريق", (200, None)),
        ("inference_failure", InferenceError("boom"), "x", (503, "inference_failed")),
        ("decode_error", decode_error(), "x", (503, "inference_failed")),
        ("no_speech", None, "", (422, "no_speech")),
        ("client_disconnect", asyncio.CancelledError(), "x", (None, None)),
    ],
)
def test_fr018_nfr015_zero_audio_files_after(
    h: Harness,
    case: str,
    error: BaseException | None,
    text: str,
    expected: tuple[int | None, str | None],
) -> None:
    status, code = expected
    h.transcriber.error = error
    h.transcriber.text = text
    with h.client() as client:
        try:
            response = client.post("/transcribe", files=_audio(), headers=KEY)
        except (asyncio.CancelledError, RuntimeError):
            response = None  # abandoned mid-inference: the app returns no response at all

    if status is not None:
        assert response is not None
        assert response.status_code == status
        if code is not None:
            assert response.json()["code"] == code
    assert len(h.transcriber.seen_paths) == 1, case
    assert not h.transcriber.seen_paths[0].exists()
    assert h.audio_files_left() == []


# ---- Logs ----------------------------------------------------------------------------------------


def test_fr018_logs_never_contain_text_or_transcript(
    h: Harness, caplog: pytest.LogCaptureFixture
) -> None:
    h.transcriber.text = f"{MARKER} transcript"
    formatter = AllowlistJsonFormatter()
    with h.client() as client:
        # create_app() resets the "istigaba" handlers and the logger doesn't propagate,
        # so the capture handler is attached afterwards.
        logging.getLogger("istigaba").addHandler(caplog.handler)
        client.post("/extract", json={"text": f"{MARKER} حريق"}, headers=KEY)
        client.post("/transcribe", files=_audio(MARKER.encode()), headers=KEY)
        h.extractor.error = InferenceError(MARKER)
        client.post("/extract", json={"text": MARKER}, headers=KEY)
        client.post("/extract", json={"text": MARKER, "user_id": MARKER}, headers=KEY)

    logging.getLogger("istigaba").removeHandler(caplog.handler)
    lines = [formatter.format(record) for record in caplog.records]
    assert lines
    for line in lines:
        assert MARKER not in line
        assert "voice.m4a" not in line
