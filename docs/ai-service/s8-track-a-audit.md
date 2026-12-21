# S8 Track A publication audit

21 December 2026 · published implementation at `2fa7a4c` · [Decision register](../plans/S8.md) · [Mobile handoff](../api/CONTRACT_NOTES_TRACK_B.md#s8-mobile-integration-checklist)

**Track A graduation engineering closed on 21 December 2026.** All four jobs passed in [CI run 50860431371](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/50860431371). The owner deferred the outstanding multi-speaker emergency speech and production-class B9–B12 requirements to deployment. Track B integration and joint mobile acceptance remain pending. Production stays disabled.

## S8a

| Step | Classification | Evidence |
|---|---|---|
| A0 | Complete | App instructions, [labelling guide](annotation-guidelines.md), [speech guide](speech-transcription-guide.md), [classification protocol](test-plan.md), [ledger](gp7-runs.json). |
| A0 consent, B0, B2 | Explicitly deferred or superseded by an approved owner decision | Synthetic route, licensed speech research, no external recruitment, consent pack or human annotation tool. |
| A1, A2 | Complete | Six operations, named errors and examples, generated types, both locales, ERD, migration up/down and backfill tests. Local migration applied. No drift in 19 tables and eight enums. |
| A3 | Complete | Authenticated loopback routes, default-off gates, concurrency, windows, registry, response shapes and OpenAPI snapshot. |
| A4 | Complete | Redacted gateway, deadlines, conditional single extraction retry, no transcription retry, reservation and release rules for the shared 10/hour create quota. Audit removed the client filename from the internal request. |
| A5 | Complete | Text and voice creation, get, edit and cancel, 32 KiB JSON and 6 MiB multipart caps, 5 MiB/60 s audio validation, 413/422/429/503 handling, manual fallback and DB timeout tests. Upload now removed on transcription exit before extraction. |
| A6 | Complete | H1 sign-off `2a36da5`. Only explicit confirmation creates a report. First confirmation 201, replay 200 for the same report. Reviewable source remains author-only. Operator and field projections use the confirmed description. Anonymous identity suppression, priority, event and privacy tests pass. |
| A7 | Complete | 168 h from creation, successful edit or first cancellation. Expired unconfirmed drafts answer 404 even before deletion. Confirmed drafts are exempt. Batch purge, lock skipping, heartbeat and scheduled health checks tested. Target-host capacity is separate. |
| A8, A9 | Complete | Hash and isolation preconditions, aggregate metrics and Wilson intervals, WER/CER and run log. Typed optional manual fallback in `635428e`. The shared config now mirrors both editable field lengths. |
| A10 local | Complete | Traceability includes FR-013–018 for engineering, 48 IDs declared. Local checks below. |
| A10 publication | Complete | Synchronized main published. Config `bbab14a` is isolated. API, AI service, JavaScript and secret scan passed on `2fa7a4c`. |

## S8b

| Step | Classification | Evidence or remaining work |
|---|---|---|
| B1, B3 | Complete | Rubric v0.5 and pilots, 3,000 train / 500 dev / 600 restricted, approved dev exception, blind verification, targeted top-up provenance and split isolation in [B3 §17](../plans/S8b-synth.md). The requested S-8 owner spot-check remains unconfirmed and expressly nonblocking. |
| B4, B5 | Complete | [Recorded eligibility and pins](compat-report-s8b.md), Colab T4 smoke and resume, guarded upload, isolated inference and speech environments. AraBERT excluded, MARBERTv2 research only. No inference of distribution or production rights from academic use. |
| B6, B7 | Complete | [Four completed runs and dev evidence](../plans/S8b-colab-whisper.md) §9. Dev-only selection and thresholds, token maxima, no training truncation, 500-row ONNX parity. Frozen Mix step 376, shared heads, 128-token windows with 31 content tokens of overlap, mean logits, 48-window rejection. No dev example required multiple windows. Long-input quality remains unestablished. |
| B8 | Complete | [Approved C-1 research route](whisper-benchmark-s8b.md), 72 configurations, selected large-v3 CUDA FP16, Arabic, beam 5, VAD. Held-out WER 0.299 / 0.326. Reused results. Speaker overlap cannot be excluded. |
| B9 classification | Complete | [Run 1](gp7-results.md) exhausted the one-run authorization. Permanent Attempt 2 freeze. No further restricted input access. |
| B9 speech and pipeline diagnostics | Complete | [12 paired dev clips and separate Laravel rehearsal](s8-local-results.md). WER 30.52%, P50/P95 2.40/4.44 s for local voice processing. Nine of ten type agreements were shared abstentions. No incident truth labels. |
| B9 formal speech and paired incident acceptance | Deferred by owner to deployment | C-1 supports research ASR results. No independently incident-labelled audio and reference set or approved replacement acceptance evidence. Do not reopen held-out material or recruit participants. |
| B10, P-6 | Deferred by owner to deployment | No authorized production-class host and database, representative workload or eligible timing corpus. See the prerequisites below. |
| B11, B12 production | Deferred by owner to deployment | G-D11/G-HOST and G-D10/G-ACTIVATE are closed to execution. Deployment, production monitoring, capacity logging and controlled rollback verification depend on those decisions and target-host evidence. |
| Local demonstration | Complete | [Launcher and walkthrough](s8-expo-demo.md). Temporary process settings, local PostgreSQL, private key, startup probes and shutdown. PHP process limits now permit Laravel to enforce the approved upload caps. |
| B13 | Conditional study outside graduation closure | Q12 has no approved user-facing character cap. Short dev inputs cannot establish one for long messages. Retain the byte and window guards, the 4,000-code-point reviewed description limit and no truncation. |
| Mobile changes | Track B responsibility | [Exact handoff](../api/CONTRACT_NOTES_TRACK_B.md#s8-mobile-integration-checklist). No Track B edits. |
| Live device acceptance | Joint integration or acceptance | Expo microphone, permissions and deletion, review notice before Confirm, anonymous text and voice delivery, queue refresh and staff view. Verify the matching report IDs and 503 fallback. |

## Acceptance and owner decisions

**NFR-005.** The approved synthetic I-1 result is 584/600 (97.33%), worst incident recall 42/45. Critical underestimation 9/113 (7.96%), plus two abstentions, gives 11/113 missed (9.73%). Severity κ 0.9462 and location token F1 0.9475 passed their separate benchmarks. The selected synthetic mix and blind agreement filter limit generalization. Keep the broad requirement open in traceability under the approved protocol.

**NFR-003.** The approved client measure is draft round trip plus confirm round trip, excluding recording and citizen review. S8 §3.6 requires a production-class full stack with throttled 4G, at least 400 speech cases, P95 ≤40 s, P99 ≤60 s and every successful case under 120 s. Failures count as infinity. Audio and text server P95 limits are 25 s and 3 s. One local text draft (1.24 s), one voice draft (3.48 s) and individual confirmation times cannot establish the distribution. The original text timing design references restricted classification inputs. The permanent freeze rules out that replay. An authorized alternative timing corpus or an explicit scope deferral is needed.

**Before production only.** Choose a target and approve G-HOST-TEST/G-HOST, deployment eligibility and storage. Verify edge body limits and JSON 413 responses, gateway and FPM timeouts, FFprobe and DB latency, durability settings and cleanup after abnormal termination (U-10, U-18–23). U-15 requires owner-approved volume, reference period, burst floor, minimum pilot count and scheduler delay estimate. P-6 must show μ_h ≥ 12 × A_plan(W) and δ_obs + b <5 minutes. Verify the one-minute scheduler, health checks every five minutes, purge every 30 minutes with the 20-minute mutex, warning/critical/breach routing and absence alert after 15 minutes. The daily rolling capacity log belongs to the gated activation work. Verify PC-1, monitoring and rollback before a separate activation decision.

**Owner decision, 21 December 2026.** The deployment deferral changes graduation scope only. It leaves the evidence gaps and all safety thresholds intact. No external participants or annotators, including for the [proposed pilot](s8-speech-feasibility.md). No further restricted evaluation, calibration or training. NFR-003 and NFR-005 remain open. Deployment requires separately authorized evidence and activation.

## Publication inventory

- Remote tag `s8b-gp7-syr-synth-v1-mix-a2` is the original annotated object `8c805b6dfcc15be4eb197bf0ef456807ed1b2a71` on `6f37e6bd26cb8f7c30e5dd369627b6eca7ed9982`. Merge `f150d49` preserved all 30 files from the incoming Track B changes through `26cf197`. No frozen commit, ledger or evidence changed.
- Published the API fixes, regression and workflow tests, demo scripts, paired evaluation tooling, template, guides, evidence and status. Verified the sync detector reports shared config and handoff notes from `26cf197`. Track B runs `/sync-track-a` after pulling.
- Published the five standalone research files in `878d2e4`. These are `eval/speech/fetch_stt_models.py`, `syra_fetch.py`, `requirements-bench.in`, `requirements-bench.lock` under the AI service and [the aggregate report](whisper-benchmark-s8b.md). The fetchers pin source revisions. The benchmark lock has 33 hashed pins and the inference overlay has 27. Both local environments passed pip checks. No fetcher or benchmark was run.
- Exclude local credentials, data, checkpoints, model bundles, audio, hypotheses and caches. Keep the sanitized tracked environment template. No branch, stash or worktree was created.

## Local verification

Pint, Larastan, 1,199 Pest tests with 10,238 assertions (CLI memory override 1 GiB), schema drift, OpenAPI lint and generated types passed. The two H2/H3 regression checks failed before the fix and passed afterward. AI checks passed Ruff, formatting, strict mypy, 141 tests and snapshot validation. One existing TestClient deprecation warning remains. Verified the five Mix and seven Whisper file hashes without inference on evaluation data. The updated launcher checked the extensionless silent upload, model version, Laravel health, Reverb handshake and Web Ops HTML.

The synchronized workspace passed lint, type checking, token generation checks and traceability. JavaScript tests passed 1,577 with 158 skipped across mobile-auth and mobile apps. Both local mobile Jest runs warned about worker shutdown. Device acceptance remains pending.

## Publication corrections

- The [first run](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/50854703221) flagged four historical generic-key matches. All four values equal the SHA-256 computed from the frozen tokenizer file. Commit `edd0aef` records only those exact fingerprints in `.gitleaksignore`. No file, path or scanner rule was exempted.
- The [next run](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/50855353797) passed secret scanning and reproduced the API audit failure. Composer reported 32 advisories affecting nine existing dependencies. Commit `2fa7a4c` updated those and the required PSR-7 patch within their major versions. No package addition, removal, requirement or audit policy change. Both installed and locked audits passed. Pint, Larastan, all 1,199 API tests, schema verification and the remote workflow passed.
- No production-class measurement, activation, collection, restricted access or repeat benchmark took place during publication.
