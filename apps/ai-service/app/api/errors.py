"""S8 error taxonomy (plan §3.1).

- No inference: `ai_disabled`, `model_not_loaded`, `busy` (503).
- Inference attempted: `inference_failed` (503), `no_speech` (422).
- Rejected before inference: `input_too_long` (422), `malformed_request` (400),
  `payload_too_large` (413).

Messages never echo any input.
"""

from typing import Final

from fastapi.responses import JSONResponse

from app.core.logging import logger
from app.core.request_id import current_request_id

MESSAGES: Final = {
    "ai_disabled": "The AI component is disabled.",
    "model_not_loaded": "No model is loaded.",
    "busy": "The AI component is busy.",
    "inference_failed": "Inference failed.",
    "no_speech": "No speech was recognised.",
    "input_too_long": "The text is too long to process in full.",
    "malformed_request": "The request is malformed.",
    "payload_too_large": "The request body is too large.",
}

ERROR_RESPONSES: Final[dict[int | str, dict[str, object]]] = {
    400: {"description": "malformed_request"},
    401: {"description": "unauthenticated"},
    413: {"description": "payload_too_large"},
    422: {"description": "input_too_long or no_speech"},
    503: {"description": "ai_disabled, model_not_loaded, busy or inference_failed"},
}


class ServiceError(Exception):
    """Raised inside a route; answered once with `error()`."""

    def __init__(self, status: int, code: str) -> None:
        super().__init__(code)
        self.status = status
        self.code = code


def error(status: int, code: str) -> JSONResponse:
    if code == "inference_failed":
        logger.warning(
            "ai.inference_failed", extra={"request_id": current_request_id.get(), "status": status}
        )
    return JSONResponse(status_code=status, content={"code": code, "message": MESSAGES[code]})
