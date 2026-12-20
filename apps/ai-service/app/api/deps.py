"""Shared route dependencies."""

from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.config import Settings, get_settings
from app.core.security import require_internal_key
from app.services.interfaces import IncidentExtractor, Transcriber
from app.services.slots import InferenceSlots
from app.services.unavailable import UnavailableExtractor, UnavailableTranscriber


def protected_router() -> APIRouter:
    """Router whose every route requires X-Internal-Key. /transcribe and /extract go here (S8)."""
    return APIRouter(dependencies=[Depends(require_internal_key)])


def get_transcriber(request: Request) -> Transcriber:
    model: Transcriber = getattr(request.app.state, "transcriber", UnavailableTranscriber())
    return model


def get_extractor(request: Request) -> IncidentExtractor:
    model: IncidentExtractor = getattr(request.app.state, "extractor", UnavailableExtractor())
    return model


@lru_cache
def _slots(limit: int, queue: int, operation: str) -> InferenceSlots:
    return InferenceSlots(limit=limit, queue=queue)


def get_extract_slots(settings: Annotated[Settings, Depends(get_settings)]) -> InferenceSlots:
    return _slots(settings.extract_concurrency, settings.extract_queue, "extract")


def get_transcribe_slots(settings: Annotated[Settings, Depends(get_settings)]) -> InferenceSlots:
    return _slots(settings.transcribe_concurrency, settings.transcribe_queue, "transcribe")
