"""Internal JSON between Laravel and the ai-service (S8 plan §3.1).

Label-based; no identity and no description.
"""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field


class IncidentSlug(StrEnum):
    """The 12 FR-008 manual types (C1, feasibility §5.1). No SOS (D-25)."""

    FIRE = "fire"
    GAS_LEAK = "gas_leak"
    COLLAPSE = "collapse"
    FLOOD = "flood"
    TRAFFIC_ACCIDENT = "traffic_accident"
    THEFT = "theft"
    SUSPICIOUS_ACTIVITY = "suspicious_activity"
    HARASSMENT = "harassment"
    BLACKMAIL = "blackmail"
    MISSING_PERSON = "missing_person"
    MEDICAL_EMERGENCY = "medical_emergency"
    HEALTH_HAZARD = "health_hazard"


class Severity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ExtractRequest(BaseModel):
    """Only the text. Any other field (an identifier, a report id) is rejected (H3, NFR-014)."""

    model_config = ConfigDict(extra="forbid", strict=True)

    text: str = Field(min_length=1)


class TypeLabel(BaseModel):
    label: IncidentSlug | None
    confidence: float = Field(ge=0.0, le=1.0)


class SeverityLabel(BaseModel):
    label: Severity | None
    confidence: float = Field(ge=0.0, le=1.0)


class ExtractResponse(BaseModel):
    """Labels are null below the manifest thresholds (H5).

    No description: Laravel builds it from the citizen's own text (A-4).
    """

    type: TypeLabel
    severity: SeverityLabel
    location_text: str | None = Field(max_length=255)
    nlp_model_version: str = Field(min_length=1, max_length=128)


class TranscribeResponse(BaseModel):
    """The raw transcript (T2) and the STT version only. Never stored or logged by this service."""

    text: str
    stt_model_version: str = Field(min_length=1, max_length=128)


class ErrorResponse(BaseModel):
    code: str
    message: str
