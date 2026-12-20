"""POST /extract: text → type, severity, location span, nlp model version (S8 plan §3.1, §3.8)."""

from typing import Annotated

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.api.deps import get_extract_slots, get_extractor, protected_router
from app.api.errors import ERROR_RESPONSES, ServiceError, error
from app.core.config import Settings, get_settings
from app.schemas.ai import (
    ExtractRequest,
    ExtractResponse,
    IncidentSlug,
    Severity,
    SeverityLabel,
    TypeLabel,
)
from app.services.interfaces import (
    Extraction,
    IncidentExtractor,
    InferenceError,
    ModelNotLoadedError,
)
from app.services.slots import BusyError, InferenceSlots

LOCATION_MAX = 255

router = protected_router()


async def _read_capped(request: Request, limit: int) -> bytes:
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > limit:
            raise ServiceError(413, "payload_too_large")
    return bytes(body)


def _response(result: Extraction, extractor: IncidentExtractor) -> ExtractResponse:
    thresholds = extractor.thresholds
    if result.type_slug is not None and result.type_slug not in set(IncidentSlug):
        raise InferenceError("label outside the 12 FR-008 types")
    if result.severity is not None and result.severity not in set(Severity):
        raise InferenceError("severity outside the four levels")
    type_label = result.type_slug if result.type_confidence >= thresholds.type else None
    severity_label, severity_confidence = result.severity_suggestion(thresholds)
    location = result.location_text
    # L-6: a span longer than the column is dropped, never cut.
    if location is not None and len(location) > LOCATION_MAX:
        location = None
    return ExtractResponse(
        type=TypeLabel(
            label=IncidentSlug(type_label) if type_label else None,
            confidence=result.type_confidence,
        ),
        severity=SeverityLabel(
            label=Severity(severity_label) if severity_label else None,
            confidence=severity_confidence,
        ),
        location_text=location,
        nlp_model_version=result.nlp_model_version,
    )


async def _run(
    request: Request,
    settings: Settings,
    extractor: IncidentExtractor,
    slots: InferenceSlots,
) -> ExtractResponse:
    if not settings.extraction_enabled:
        raise ServiceError(503, "ai_disabled")
    raw = await _read_capped(request, settings.max_extract_body_bytes)
    try:
        body = ExtractRequest.model_validate_json(raw)
    except ValidationError as invalid:
        raise ServiceError(400, "malformed_request") from invalid

    try:
        # L-3: decided before any inference.
        if (
            await run_in_threadpool(extractor.window_count, body.text)
            > settings.max_extract_windows
        ):
            raise ServiceError(422, "input_too_long")
        async with slots.admit():
            result = await run_in_threadpool(extractor.extract, body.text)
        return _response(result, extractor)
    except ServiceError:
        raise
    except ModelNotLoadedError as missing:
        raise ServiceError(503, "model_not_loaded") from missing
    except BusyError as busy:
        raise ServiceError(503, "busy") from busy
    except Exception as failure:
        raise ServiceError(503, "inference_failed") from failure


@router.post(
    "/extract",
    response_model=ExtractResponse,
    responses=ERROR_RESPONSES,
    tags=["ai"],
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": ExtractRequest.model_json_schema()}},
        }
    },
)
async def extract(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    extractor: Annotated[IncidentExtractor, Depends(get_extractor)],
    slots: Annotated[InferenceSlots, Depends(get_extract_slots)],
) -> ExtractResponse | JSONResponse:
    """Body `{text}` only. 422 `input_too_long` is decided before any inference (L-3)."""
    try:
        return await _run(request, settings, extractor, slots)
    except ServiceError as failure:
        return error(failure.status, failure.code)
