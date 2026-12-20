"""Service settings from environment variables (prefix AI_) or apps/ai-service/.env."""

from functools import lru_cache
from pathlib import Path
from typing import Final, Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

#: The service binds to loopback only (apps/ai-service/CLAUDE.md). Not configurable on purpose.
BIND_HOST: Final = "127.0.0.1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AI_", env_file=".env", extra="ignore")

    internal_key: SecretStr = SecretStr("")
    models_dir: Path | None = None
    model_version: str = "unset"

    # S8 feature gates (feasibility §7): both off until activation is approved (G-ACTIVATE).
    # Off → 503 `ai_disabled` without inference.
    stt_enabled: bool = False
    stt_device: Literal["cuda", "cpu", "auto"] = "cuda"
    extraction_enabled: bool = False

    # Private folder for the temporary audio file (H2: deleted in `finally` on every path).
    audio_tmp_dir: Path | None = None

    # Byte caps checked before any work. Laravel already enforces 6 MiB audio and 32 KiB JSON
    # (S8 §3.8).
    max_audio_bytes: int = Field(default=6 * 1024 * 1024, ge=1)
    max_extract_body_bytes: int = Field(default=64 * 1024, ge=1)

    # L-3: more windows than this → 422 `input_too_long` before inference (provisional until B6).
    max_extract_windows: int = Field(default=48, ge=1)

    # L-4: in-flight limit plus a bounded queue per operation; beyond it → 503 `busy`.
    extract_concurrency: int = Field(default=4, ge=1)
    extract_queue: int = Field(default=4, ge=0)
    transcribe_concurrency: int = Field(default=1, ge=1)
    transcribe_queue: int = Field(default=1, ge=0)


@lru_cache
def get_settings() -> Settings:
    return Settings()
