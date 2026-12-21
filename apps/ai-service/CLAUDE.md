# apps/ai-service — FastAPI (STT + extraction)

Read root `CLAUDE.md` first. Python **3.13** is pinned in `pyproject.toml` and `.python-version`. This FastAPI service uses faster-whisper large-v3 and the frozen CAMeLBERT-Mix Attempt 2 ONNX bundle in the separate local inference environment. See [the S8 evidence](../../docs/ai-service/s8-local-results.md) and [demo](../../docs/ai-service/s8-expo-demo.md). Keep the ordinary dev and CI gates off.

## Rules

- Bind `127.0.0.1` only. Every route (except minimal `/health`) requires `X-Internal-Key`.
- Endpoints (S8 §3.1): `POST /transcribe`: exactly one multipart part `audio` → `{text, stt_model_version}` (raw transcript). `POST /extract`: `{text}` only → `{type: {label, confidence}, severity: {label, confidence}, location_text, nlp_model_version}`. **`/extract` returns no description**: the proposed description is Laravel's safe cleanup of the citizen's text (A-4). Gates `AI_STT_ENABLED` / `AI_EXTRACTION_ENABLED` are off by default → 503 `ai_disabled` without inference.
- Errors: no inference → `ai_disabled`, `model_not_loaded`, `busy` (503); inference attempted → `inference_failed` (503), `no_speech` (422); rejected before inference → `input_too_long` (422), `malformed_request` (400), `payload_too_large` (413). Body `{code, message}`; messages never echo input.
- **No persistence. Audio is processed from a temp file removed in `finally`** (H2). **Never log bodies, transcripts or audio**; log only `request_id`, duration, `model_version`, status (H3).
- Input contains no user identity; reject/ignore any such field.
- STT selection is fixed to large-v3, Arabic transcription, beam 5, VAD and no previous-text conditioning. The selected local path is `AI_STT_DEVICE=cuda` with float16. The CPU int8 option is diagnostic only. Models stay outside Git.
- Labels (C1): type is one of the 12 FR-008 slugs (`fire`, `gas_leak`, `collapse`, `flood`, `traffic_accident`, `theft`, `suspicious_activity`, `harassment`, `blackmail`, `missing_person`, `medical_emergency`, `health_hazard`) or `null`; never SOS. Severity is `low`/`medium`/`high`/`critical` or `null`. Label→`report_types.id` mapping is Laravel's job, not this service's.
- Type, severity and the location span come from the fine-tuned encoder(s) (G-D1 decides shared vs task-specific). Location (C5, LOC-1) is an ML span returned as text only, never coordinates and never geocoded; a Syrian gazetteer only validates it for metrics. A span over 255 characters → `null`, never cut.
- Thresholds (C6) are tuned on the dev set only and read from the model manifest; below threshold → `null` (H5). Models load once at startup from `AI_MODELS_DIR/{stt,nlp}/<name>@<version>/manifest.json` after the SHA-256 check; never downloaded at runtime.
- Limits: long text is split into overlapping windows, never truncated (L-2); more than 48 windows → 422 `input_too_long` before inference (L-3); bounded concurrency and queue → 503 `busy` (L-4).
- Commit `docs/ai-service/openapi.json`; CI fails on drift.
- Tests use pytest IDs and fixtures. Verify temporary audio cleanup on success and failure. The [GP-7 evaluation](../../docs/ai-service/gp7-results.md) is complete. Keep Attempt 2 permanently frozen. Never invoke the restricted evaluator again, tune from results or repeat the completed benchmarks.

## Structure

```
app/
├── main.py
├── api/{routes/(transcribe,extract,health).py, deps.py}   # routes thin: validate → call service → return schema
├── schemas/                 # Pydantic request/response models (incl. stt_model_version / nlp_model_version)
├── services/{interfaces,unavailable,windowing,slots,registry}.py   # S8b adds the model implementations
├── core/{config,security,logging,request_id}.py
└── models/                  # loaders only; weights live in AI_MODELS_DIR, never in git
tests/        eval/
```

## Do / Don't

- Do: type everything (mypy strict); services are pure/testable and take explicit inputs; load models once at startup.
- Do: temp audio in a `tempfile` and delete in `finally`; return `null` fields when confidence is below threshold.
- Don't: log request bodies, transcripts, audio or filenames; no `print`; no persistence of any kind.
- Don't: accept or forward user identifiers; don't import Laravel concepts (no report ids, no type ids).
- Don't: expose routes without `X-Internal-Key`; don't bind to `0.0.0.0`.
- Don't: block the event loop with model inference in async routes (use threadpool/`run_in_executor`).

## Commands

`python -m venv .venv && source .venv/Scripts/activate` · `pip-sync requirements-dev.lock` · `ruff check . && ruff format --check .` · `mypy .` · `pytest` · `uvicorn app.main:app --host 127.0.0.1 --port 8001`

For the already provisioned Windows stack, run `node scripts/s8-demo.mjs --serve` at the repository root. Never install the benchmark or training locks into the server environment.
