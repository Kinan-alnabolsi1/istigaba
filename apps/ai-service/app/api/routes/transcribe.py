"""POST /transcribe: one audio part → raw transcript + STT version (S8 plan §3.1; H2, H3).

The audio goes to a private temp file that is deleted in `finally` on every path, including an
abandoned request. Any other form field or a second file is rejected before anything is written.
"""

import asyncio
import contextlib
import os
import shutil
import tempfile
from pathlib import Path
from threading import Event
from typing import Annotated, BinaryIO

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from starlette.datastructures import FormData, UploadFile

from app.api.deps import get_transcribe_slots, get_transcriber, protected_router
from app.api.errors import ERROR_RESPONSES, ServiceError, error
from app.core.config import Settings, get_settings
from app.schemas.ai import TranscribeResponse
from app.services.interfaces import ModelNotLoadedError, Transcriber
from app.services.slots import BusyError, InferenceSlots

CHUNK = 64 * 1024

router = protected_router()


def _store(source: BinaryIO, settings: Settings) -> Path:
    """Copy the upload into a private temp file (blocking: runs in the threadpool)."""
    directory = settings.audio_tmp_dir or Path(tempfile.gettempdir()) / "istigaba-ai-audio"
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    handle = tempfile.NamedTemporaryFile(dir=directory, prefix="a-", delete=False)  # noqa: SIM115
    path = Path(handle.name)
    try:
        with handle:
            shutil.copyfileobj(source, handle, CHUNK)
        if path.stat().st_size > settings.max_audio_bytes:
            raise ServiceError(413, "payload_too_large")
    except BaseException:
        _discard(path)
        raise
    return path


def _discard(path: Path | None) -> None:
    """Delete the temp audio (H2). Synchronous on purpose: it must run even during cancellation."""
    if path is not None:
        with contextlib.suppress(FileNotFoundError):
            os.remove(path)


async def _watch_disconnect(request: Request, cancelled: Event) -> None:
    # The multipart body has already been consumed. No competing receive loop.
    while True:
        if (await request.receive())["type"] == "http.disconnect":
            cancelled.set()
            return


async def _run(
    request: Request,
    settings: Settings,
    transcriber: Transcriber,
    slots: InferenceSlots,
) -> TranscribeResponse:
    if not settings.stt_enabled:
        raise ServiceError(503, "ai_disabled")

    form: FormData | None = None
    path: Path | None = None
    try:
        try:
            form = await request.form(max_files=1, max_fields=0)
        except Exception as malformed:
            raise ServiceError(400, "malformed_request") from malformed
        upload = form.get("audio")
        if list(form.keys()) != ["audio"] or not isinstance(upload, UploadFile):
            raise ServiceError(400, "malformed_request")
        path = await run_in_threadpool(_store, upload.file, settings)

        cancelled = Event()
        watcher = asyncio.create_task(_watch_disconnect(request, cancelled))
        try:
            async with slots.admit():
                result = await run_in_threadpool(transcriber.transcribe, path, cancelled=cancelled)
                if cancelled.is_set():
                    raise ServiceError(503, "inference_failed")
        finally:
            cancelled.set()
            watcher.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await watcher
        if not result.text.strip():
            raise ServiceError(422, "no_speech")
        return TranscribeResponse(text=result.text, stt_model_version=result.stt_model_version)
    except ServiceError:
        raise
    except ModelNotLoadedError as missing:
        raise ServiceError(503, "model_not_loaded") from missing
    except BusyError as busy:
        raise ServiceError(503, "busy") from busy
    except Exception as failure:
        raise ServiceError(503, "inference_failed") from failure
    finally:
        _discard(path)
        if form is not None:
            await form.close()


@router.post(
    "/transcribe",
    response_model=TranscribeResponse,
    responses=ERROR_RESPONSES,
    tags=["ai"],
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["audio"],
                        "additionalProperties": False,
                        "properties": {"audio": {"type": "string", "format": "binary"}},
                    }
                }
            },
        }
    },
)
async def transcribe(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    transcriber: Annotated[Transcriber, Depends(get_transcriber)],
    slots: Annotated[InferenceSlots, Depends(get_transcribe_slots)],
) -> TranscribeResponse | JSONResponse:
    """Multipart with exactly one part, `audio`. Never retried by Laravel."""
    try:
        return await _run(request, settings, transcriber, slots)
    except ServiceError as failure:
        return error(failure.status, failure.code)
