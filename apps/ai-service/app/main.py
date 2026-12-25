"""FastAPI application factory.

Run locally: uvicorn app.main:app --host 127.0.0.1 --port 8001
"""

from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI

from app.api.routes import extract, health, transcribe
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.request_id import RequestIdMiddleware
from app.services.draft_location import DraftExtractor
from app.services.incident_onnx import load_extractor
from app.services.whisper import load_transcriber

TITLE = "Istigaba AI Service"
VERSION = "0.1.0"


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    application.state.transcriber = load_transcriber(get_settings())
    application.state.extractor = DraftExtractor(load_extractor(get_settings()))
    try:
        yield
    finally:
        del application.state.transcriber
        del application.state.extractor


def create_app(protected_routers: Sequence[APIRouter] = ()) -> FastAPI:
    """Build the app. Routers passed here must come from app.api.deps.protected_router()."""
    configure_logging()
    application = FastAPI(
        lifespan=lifespan,
        title=TITLE,
        version=VERSION,
        # Internal service: no interactive docs.
        # The schema is exported to docs/ai-service/openapi.json instead.
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    application.add_middleware(RequestIdMiddleware)
    application.include_router(health.router)
    for router in protected_routers:
        application.include_router(router)
    return application


def default_routers() -> list[APIRouter]:
    """The protected S8 routes (/transcribe, /extract); both answer 503 until their gate is on."""
    return [transcribe.router, extract.router]


app = create_app(protected_routers=default_routers())
