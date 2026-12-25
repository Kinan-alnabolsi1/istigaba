"""FR-016: draft location suggestions must not split source words."""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app, default_routers
from app.services import draft_location
from tests.conftest import TEST_KEY
from tests.fakes import FakeExtractor


@pytest.mark.parametrize(
    ("text", "candidate", "expected"),
    [
        ("حريق بمحل فاضي", "بمح", None),
        ("حريق بحلب", "حلب", None),
        ("حريق بحلب، دخان", "بحلب", "بحلب"),
        ("حريق قرب المزّة", "المز", None),
        ("حريق بحلب", None, None),
    ],
)
def test_fr016_reject_incomplete_words_at_service_boundary(
    monkeypatch: pytest.MonkeyPatch, text: str, candidate: str | None, expected: str | None
) -> None:
    settings = Settings(internal_key=TEST_KEY, extraction_enabled=True, stt_enabled=False)
    engine = FakeExtractor(location=candidate)
    monkeypatch.setattr("app.main.load_extractor", lambda _: engine)
    app = create_app(default_routers())
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as client:
        response = client.post(
            "/extract", json={"text": text}, headers={"X-Internal-Key": TEST_KEY}
        )
    assert response.status_code == 200
    assert response.json()["type"]["label"] == "fire"
    assert response.json()["location_text"] == expected


@pytest.mark.parametrize(
    ("tail", "expected"),
    [
        ([(10, 14, 2), (14, 16, 2), (17, 20, 2), (21, 28, 2)], "بالمزة قرب الحديقة"),
        ([(10, 14, 1), (14, 16, 2)], "بالمزة"),
        ([(10, 14, 2)], None),
        ([(10, 16, 1), (17, 20, 0), (21, 28, 1)], None),
        ([], None),
    ],
)
def test_fr016_recover_only_one_intact_model_span(
    monkeypatch: pytest.MonkeyPatch, tail: list[tuple[int, int, int]], expected: str | None
) -> None:
    text = "بمحل فاضي بالمزة قرب الحديقة"
    tags = [(0, 0, 2), (0, 3, 1), (3, 4, 0), (5, 9, 0), *tail, (0, 0, 2)]
    model = FakeExtractor(location="بمح")
    original = model.extract(text)
    monkeypatch.setattr(draft_location, "_span_tags", lambda *_: tags)
    assert draft_location.DraftExtractor(model).extract(text) == replace(
        original, location_text=expected
    )


def test_fr015_ignore_stray_inside_tags_before_the_broken_start(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    text = "حريق بمحل فاضي"
    tags = [(0, 4, 2), (5, 8, 1), (8, 9, 0), (10, 14, 0)]
    monkeypatch.setattr(draft_location, "_span_tags", lambda *_: tags)
    model = FakeExtractor(location="بمح")
    assert draft_location.DraftExtractor(model).extract(text).location_text is None
