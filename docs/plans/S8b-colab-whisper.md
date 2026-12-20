# S8b — Colab preparation (B5) and Whisper benchmark (B8) (Track A) [FR-013, FR-014, FR-016, NFR-003, NFR-005]

Status: **Approved for execution by the owner on 2026-12-18** (Q-1..Q-10, seventh owner record in `S8.md` §10). Speech route C-1: frozen SYRA dev + held-out test subsets (no external participants, no emergency-call claim). Execution log: §9. Decision register stays `docs/plans/S8.md` §7; this file adds no decision of its own. Colab/Drive rules: `docs/plans/S8b-synth.md` §6 and §14.6. Speech design: `docs/plans/S8-ai-feasibility.md` §3.2, §4.2, §6, §8.

## 0. Session start (2026-12-18)

- `main` is 1 ahead (`e9520e4`, local), 3 behind `origin/main`; working tree clean at start. No pull yet: `git pull --rebase` happens only before a push, after asking the owner.
- Agent branches and stashes: same set as S8 §0 (none relevant to S8b). Nothing recorded.
- Machine now: RTX 4050 Laptop 6 GB VRAM (driver 610.91); **104 GB free on C:** (S8 §0 recorded 28.2 GB on 2026-12-12). `AI_MODELS_DIR` (`%USERPROFILE%\istigaba-models`) does not exist yet. ai-service venv: Python 3.13.17, no ML package.
- Data: synthetic train/dev splits **do not exist yet** (scale-up generation not started). So Colab work here is preparation only; real training waits for B3.

## 1. Gate check

| Step / gate | Requires | Status today | Blocks |
|---|---|---|---|
| B5 / **G-DEP-TRAIN** | G-D9 + compatibility report + owner approval of exact pins | **Blocked**: G-D9 Pending; report not written | Any install, locally or on Colab |
| B7, B8 / **G-DEP-INF** | G-D9 + compatibility report + owner approval of exact pins | **Blocked**: same | faster-whisper, CUDA runtime wheels |
| **G-D9** | Separate training and inference locks; compatibility report before install | **Pending Approval** | both dependency gates |
| **G-DL** (per item) | G-D8 (per-download rule) + M-LIC (license rule) | **Blocked per item**: G-D8 Pending as a rule (only GeoNames approved individually); M-LIC Pending | every model or dataset download |
| B8 / **G-SPEECH** | G-D7 (speech independence) + speech gold design | **Pending Approval**, and the gold design **conflicts** with a later owner decision (§2 C-1) | the whole B8 row as written |
| G-METRICS / **M-WER** | WER/CER normalization (feasibility §6.3) | **Pending Approval** | reporting WER/CER (latency and memory can be measured without it) |
| A-3 | Forced `ar` vs auto-detect, compared on speech dev only | Proposed (decided by B8 measurement) | — |
| P-3 (generator terms) | Owner check | **Checked by the owner 2026-12-18** (recorded in S8 §10, S8b-synth §14.1/§15/§16.12) | Not relevant to this plan; generation still not started |

## 2. Conflicts and gaps (need an owner answer, not my choice)

- **C-1 Speech gold set vs "no external participants".** Feasibility §6.2 designs the speech gold set as ≥ 400 utterances from ≥ 40 consenting adult speakers. The owner decided on 2026-12-16 that S8b has no external participants (G-PEOPLE superseded). G-SPEECH and G-ACTIVATE ("speech gold pass") still depend on that gold set. Options: (a) keep a human-recorded gold set as a separate, explicitly approved exception; (b) a held-out SYRA subset as the speech test (its license allows evaluation, but it is podcast speech, not emergency calls, and feasibility called it "not the gold test set"); (c) defer the speech gold set and run only the dev benchmark now (G-SPEECH split into a dev-benchmark part and a gold part). **Recommendation: (c) now**, decide (a)/(b) before B9.
- **C-2 Where the Whisper benchmark runs.** SYRA is real (non-synthetic) speech under a no-re-hosting license, and §6 allows only synthetic train/dev data, models and configs on Drive. So the benchmark runs **locally only**, never on Colab/Drive. The RTX 4050 numbers are diagnostic; NFR-003 acceptance stays on the production-class host (B10).
- **C-3 Python on Colab.** The project pins Python 3.13; the Colab runtime ships its own Python, torch and CUDA. The training lock must be valid for Colab's runtime, not for 3.13 on Windows. The compatibility report states both, and the run manifest logs the actual versions.
- **C-4 SYRA access.** If the Hugging Face dataset is gated, accepting its terms is the owner's action (I don't accept terms for you).
- **C-5 Smoke data for Colab.** Real train/dev splits don't exist yet. A Colab smoke run needs either a tiny fixture I write in-session (synthetic, a few rows) or pilot items. Pilot items are synthetic but are not a frozen split, so uploading them needs your explicit OK.

## 3. Scope

**In:** (W) a local Whisper dev benchmark per feasibility §6.4 on a SYRA dev sample; (C) Colab preparation: training environment design, an interruption-safe training scaffold, the Drive upload guard, and one smoke run.
**Out:** scale-up generation (B3), real training (B6), encoder downloads beyond one smoke checkpoint, ONNX (B7), the speech gold set (C-1), `FasterWhisperTranscriber` in the service (later in B8, under G-DEP-INF), any change to `apps/ai-service/requirements*.lock`, anything on production.

## 4. Steps (each starts only after its gates; I stop and ask before every install, download, upload and run)

| # | Work | Needs from you | Output |
|---|---|---|---|
| 1 | **Compatibility report** (research only, no install): faster-whisper / ctranslate2 wheels for Python 3.13 on Windows + CUDA 12 runtime wheels (cuBLAS, cuDNN) and their disk size; Colab's current Python/torch/CUDA; transformers / datasets / accelerate / scikit-learn / optimum pins valid there; `jiwer` vs pure-Python WER; licenses | Approve this plan; approve **G-D9** | `docs/ai-service/compat-report-s8b.md` (draft) |
| 2 | **Tests first, stdlib only** (no new dependency): Drive upload guard; run manifest; checkpoint selection for resume; benchmark statistics (§7) | Approve this plan | Failing tests, then the code, under `apps/ai-service/training/` and `apps/ai-service/eval/speech/` (code only, no data) — location needs your OK (§8 Q-9) |
| 3 | **Benchmark environment** (local): a separate venv for the benchmark, outside the service lock, pinned from step 1 | **G-DEP-INF** pins | venv under `%USERPROFILE%\istigaba-ai-data\venvs\` (outside git) |
| 4 | **Downloads** (each a separate G-DL item): `large-v3-turbo` (≈ 1.6 GB), `large-v3` (≈ 3.1 GB), optional `medium` (≈ 1.5 GB, CPU reference); a **SYRA dev sample** (2–5 h, a few Parquet shards, never the full 10.9 GB); each with source, revision, size, SHA-256 and license | One yes per item; M-LIC wording for these items; SYRA terms (C-4) | `AI_MODELS_DIR/stt/<name>@<rev>/manifest.json`; SYRA sample in `AI_DATA_DIR/speech-dev-syra/` (restricted, never uploaded) |
| 5 | **Benchmark run** (local): feasibility §6.4 matrix — models × {CUDA fp16, CUDA int8_float16, CPU int8} × {5, 15, 30, 60 s} × beam {1, 5} × VAD on/off × `ar` vs auto; load time, peak VRAM/RAM, latency P50/P95, RTF, 1/2/4 concurrent | Go for the run; M-WER approved if WER/CER are to be reported | `AI_DATA_DIR/speech-bench/<run-id>/` (aggregates only); a summary in `docs/ai-service/` after approval |
| 6 | **Colab smoke run**: training scaffold on a tiny fixture (C-5) with one small encoder checkpoint, deliberately interrupted and resumed from the Drive checkpoint | **G-DEP-TRAIN** pins; one G-DL item (checkpoint) + its M-LIC research check; your OK for the upload | Run manifest + resume proof; nothing else on Drive |
| 7 | Record results: `S8.md` §10 owner record, `progress.md`; local commit only | Gates per §6 | One commit per step, IDs in the subject |

Order: 1 → 2 → (3 → 4 → 5) and (6) independently. Steps 3–6 can't start before step 1 and their gates.

## 5. Colab / Drive design (S8b-synth §6, §14.6)

- **Allowed on Drive:** `train/kept.jsonl`, `dev/kept.jsonl` (once they exist), configs, checkpoints, run manifests. **Never:** `test-restricted/`, `supplementary-restricted/`, SYRA or any speech data, Istigaba production data, secrets, `.env`, tokens.
- **Upload guard** (local script, run before every upload): an explicit allowlist of relative paths; refuses any path under a restricted folder, any `.env*`, key or token file, and any file whose SHA-256 matches a test or supplementary file; writes an upload manifest (paths, sizes, hashes). Upload itself stays manual by you.
- **Interruption-safe training:** checkpoint to Drive every N steps (N in the config) and at epoch end, written to a temp name then renamed; resume from the newest *complete* checkpoint; seeds, package versions, GPU type and data hashes in one run manifest per run; no step depends on one long session.
- **No HF or Drive token in git or notebooks**; tokens are entered in the Colab session only, by you.
- Test evaluation never runs on Colab: locally, on the frozen exported model (GP-7).

## 6. Whisper benchmark design (feasibility §6.3–§6.4)

- **Local only** (C-2). SYRA sample read from `AI_DATA_DIR`; each clip decoded to a `tempfile` and deleted in `finally` (H2 spirit); no transcript or audio is logged or kept, only aggregates per configuration (H3 spirit). Raw per-clip transcripts, if needed for WER, stay in `AI_DATA_DIR/speech-bench/` and never in git.
- Settings: `condition_on_previous_text=False`, task `transcribe`; language `ar` vs auto (A-3, dev only); 60 s clips are the D-24 maximum and the §3.6 budget check (P95 ≤ 18 s, cap 40 s) is diagnostic here.
- VRAM sampled with `nvidia-smi`; one model loaded at a time (6 GB). Disk: keep both large models until the comparison ends, then keep one (G-D12 rule).
- Metrics: latency, RTF, memory now; WER/CER (normalized and raw), critical-term recall and hallucination (on a small non-speech set built from SYRA silence/noise segments or generated silence) only after **M-WER** is approved.

## 7. Tests first (stdlib, run with the ai-service venv `python -I`)

| Test (IDs in names) | Proves |
|---|---|
| `test_nfr005_upload_guard_refuses_test_and_supplementary_paths` | restricted folders and their file hashes never pass |
| `test_nfr005_upload_guard_refuses_env_and_secret_files` | `.env*`, key and token files never pass |
| `test_nfr005_upload_guard_allows_only_allowlisted_train_dev_configs` | anything else is refused; manifest lists exactly what passed |
| `test_nfr005_resume_picks_newest_complete_checkpoint` | partial (temp-named) checkpoints are ignored |
| `test_nfr005_run_manifest_records_seed_versions_and_data_hashes` | reproducibility fields present |
| `test_nfr003_bench_stats_p50_p95_rtf` | statistics match hand-computed values |
| `test_fr013_bench_temp_audio_removed_on_success_and_failure` | zero temp audio files remain |

Gates before each commit: ruff, ruff format, mypy strict, pytest (ai-service); the 114 synth-tool tests stay green.

## 8. Approvals still missing (questions for the owner)

- Q-1 Approve this plan (draft) — authorizes steps 1–2 only.
- Q-2 **G-D9**: separate training and inference locks; compatibility report before install.
- Q-3 **C-1**: speech gold set route (recommended: dev benchmark now, gold decision before B9).
- Q-4 **G-D7** (speech independence) and, with Q-3, **G-SPEECH** for the dev-benchmark part.
- Q-5 **G-D8** as a rule, then each download item of step 4 and step 6 separately.
- Q-6 **M-LIC** wording for Whisper weights (MIT) and SYRA (research license, no re-hosting); SYRA terms accepted by you if gated.
- Q-7 **M-WER / G-METRICS** before any WER/CER is reported.
- Q-8 **G-DEP-INF** and **G-DEP-TRAIN** pins, after the report (step 1).
- Q-9 Code location: `apps/ai-service/training/` and `apps/ai-service/eval/speech/` in git (code only), or outside git like the synth tools.
- Q-10 **C-5**: smoke data for Colab (fixture written in-session, or pilot items).

## 9. Execution log

- 2026-12-18: owner approved Q-1..Q-10 and B3 generation; B3 runs in a separate session (data outside git; it updates only `S8b-synth.md`).
- 2026-12-18: compatibility report `docs/ai-service/compat-report-s8b.md` (environments, pins, PyAV 16.1.0 fix, licenses). speech-bench and train-local venvs created outside git; benchmark lock committed-ready (`eval/speech/requirements-bench.lock`, pip-audit clean).
- 2026-12-18: owner accepted the SYRA Research Dataset License v1.0 (academic evaluation, local only, no redistribution). Whisper large-v3-turbo / large-v3 / medium (MIT) and CAMeLBERT-Mix downloaded to `AI_MODELS_DIR`. AraBERT excluded (no license). CAMeLBERT/MARBERTv2 pinned to the official SFconvertbot safetensors revisions (legacy pickle never loaded).
- 2026-12-18: SYRA has no speaker/episode metadata and one dominant source, so C-1 is implemented as distant disjoint shard blocks (dev shards 2–3, held-out 21–22) plus the Lahgtna source as a cross-source held-out set; 60 s points use constructed clips.
- 2026-12-18: tests first (stdlib): M-WER normalization, WER/CER, latency stats, subset sampling, temp-audio cleanup, upload guard, checkpoint resume, run manifest, fixture, label/BIO alignment, notebook sync, selection rule. ai-service gates green.
- 2026-12-19: local training smoke (CPU, CAMeLBERT-Mix, fixture): stop at step 12 → resume from step 10 → finish at 30; final weights identical to an uninterrupted run (max abs diff 0.0); ONNX export parity max abs diff ≈ 2.6e-6, argmax agreement 100 %.
- 2026-12-19/20: Whisper matrix 72/72, no OOM; selection large-v3 CUDA fp16 beam 5 VAD `ar` (tie-break revised before the held-out run); held-out WER 0.299 (podcast) / 0.326 (Lahgtna). Report: `docs/ai-service/whisper-benchmark-s8b.md`.
- Owner decisions relayed to B3 (recorded by that session in `S8b-synth.md`): S-4 measured per wave / 210-item sample mean (2026-12-19); dev frozen at 500 with the escalated:health_hazard 1/2 exception; S-2 rule for small groups.
- **Superseded by the execution notes below.** Colab smoke and real training required owner Drive authorization and B3 train freeze.

### 2026-12-20 Track A continuation

- B3 frozen. See S8b-synth §17.4. No separate B3-scale-up-runlog.md found. The local upload guard passed for the two final files. Run it again before transfer. No dataset uploaded at this checkpoint.
- [Colab notebook](https://colab.research.google.com/drive/1gkEVjCDYBaIRCjRXdDd3xen7qNjYvrWG) uploaded via the native file picker. Starts in fixture smoke mode on GPU. The owner handles the Drive authorization. Check for the 12 → 10 → 30 resume sequence and successful parity before real training. No cloud results claimed yet.
- Notebook bootstrap creates the package directory and checks subprocess failures. Training binds resumes to config and data, loads RNG on CPU using weights-only deserialization, checkpoints at real epoch boundaries, requires the frozen hashes and refuses real training outside hosted Colab GPU. Fresh two-step CPU fixture resume passed. No laptop fine-tuning on the dataset. Mix tokenizer lengths P95/max train 48/77, dev 50/77. No truncation at 128.
- B8 summary.json and heldout.json confirm 72 configurations and 0.299/0.326 WER. No rerun. Authenticated local service with actual CUDA large-v3 produced 422 no_speech on synthetic silence and 503 inference_failed on malformed audio, zero temp files left. B7 shared-head adapter tested with the old smoke export (65/65 type and 61/65 location exact, three-window coverage). These are fixture checks only. Real calibration, dev comparison, candidate freeze, local GP-7 and trained end-to-end checks remain.
- Hosted T4 fixture smoke passed. Stopped at 12, resumed from 10 and finished at 30. All heads agreed on 65/65 rows with maximum absolute logit differences of 1.59e-6 (type), 1.34e-6 (severity) and 2.62e-6 (BIO). Evidence in Drive `istigaba-s8b/runs/smoke-camelbert-mix/smoke-proof.json`.
- Rechecked the local upload guard and transferred only train/kept.jsonl and dev/kept.jsonl under `istigaba-s8b/data/`. Fresh hosted T4 verified fixture proof, CUDA and both pinned SHA-256 values before launching `s8b-camelbert-mix-v1`. No test, speech, production or environment files transferred.

### 2026-12-20 Hosted training complete [FR-013..018, NFR-003, NFR-005, NFR-014]

All four [Drive runs](https://drive.google.com/drive/folders/1gdm1JzAhIHsWSrvdMiThaYrjBzOuVCjs) finished 376/376 optimizer steps on a Colab Tesla T4. Each used 3,000 frozen synthetic train and 500 dev items, the shared encoder and three heads, seed 20261218, fp16, four epochs, learning rate 3e-5, length 128 and effective batch 32 (16 × 2 for XLM-R). No input truncated. Each run retained its best checkpoint by 13-class macro-F1 including `no_type`. The live notebook's last cell recomputed that score and the 12-incident-type score, counting misses and false alarms against `no_type`. It also checked the pinned revisions and completion manifests. This is a single-seed comparison on synthetic dev. It does not establish field performance or compare separate task-specific encoders.

| Candidate | Best step | Max tokens train/dev | F1 (12) | F1 (13) | Type accuracy | Severity accuracy | Exact location | Raw critical under / 94 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| CAMeLBERT-Mix | 376 | 77/77 | .9855 | .9843 | .984 | .9089 | .856 | 12 |
| CAMeLBERT-DA | 376 | 77/77 | .9713 | .9704 | .970 | .9022 | .760 | 9 |
| XLM-R base | 376 | 97/99 | .8935 | .8914 | .892 | .7178 | .828 | 29 |
| MARBERTv2 (research only) | 200 | 63/62 | .9844 | .9841 | .984 | .8911 | .098 | 15 |

Severity uses 450 labelled rows before abstention. Exact location includes absent locations. MARBERTv2 had very poor span extraction despite strong type classification. AraBERT excluded. Mix (Apache-2.0) leads on both type metrics and is the dev integration candidate. DA made fewer raw critical underestimates. No automatic deployment decision.

All four ONNX opset 18 exports achieved identical type and severity argmax and 100% span-token agreement with PyTorch on 500/500 rows. Worst absolute logit differences by table order were 1.425e-5, 1.571e-5, 3.863e-5 and 1.050e-5, below 1e-3. Verified the run manifests and export files on Drive. Copied only Mix evaluation artifacts locally to `AI_MODELS_DIR/s8b-runs/s8b-camelbert-mix-v1`. Verified all export hashes including ONNX SHA-256 `ac41fad0f958ba93294e46837dab337463c79d74ae99e6ef118313dad7d07f3b`. Windows ONNX reproduced .9842702042702043 macro-F1 (13).

**Provisional calibration.** The offline `eval.dev` tool fits temperature by dev negative log likelihood and scores a 0.05 threshold grid by correct suggestions minus errors, with zero credit for abstentions. Ties favor coverage, then proximity to the initial thresholds. This is an engineering choice for comparison, pending final metric and severity policy. Type temperature .70, threshold .45. Severity temperature .95, threshold .50. Negative log likelihood improved from .07139 to .05784 and .24315 to .24282 respectively. Mix averaged .308 tokens per character including special tokens. All dev messages fit one window, so mean logits over 25% overlapping windows is provisional. A repeated dev input verified multi-window operation only.

**Local service.** The offline bundle `AI_MODELS_DIR/nlp/istigaba-incident@s8b-camelbert-mix-v1-dev` includes hashes, source, dev curves and calibration. In-process FastAPI with an ephemeral key returned 200 on all 500 rows, 401 without credentials, 400 on empty text and 422 over the window limit. Type correct 492/500 including nulls, 451 suggestions with seven errors including two false incidents. Exact location 428/500. Of 450 severity-labelled rows, 442 suggestions, 405 correct. Critical cases had 82 correct, 11 underestimated (11.7%, above the proposed 10%) and one abstention. Raising severity threshold to .60 cut underestimates to nine but left six critical cases unanswered and reduced correct severity suggestions overall to 397. No threshold adjustment to claim a pass. Review this risk before candidate freeze.

One local SYRA **dev** clip went through CUDA Whisper large-v3 → Mix via both authenticated routes, both 200, zero leftover audio files. No audio or transcript sent to Colab. This functional check does not validate emergency speech, the full citizen flow or host latency. No restricted test evaluation. NFR-003/005 acceptance still requires the applicable S8 gates, GP-7 freeze and pre-run checks. No commit, tag, push or production switch.

### 2026-12-20 Critical severity adjustment [FR-016, NFR-005]

Owner limited optimization to two attempts. Used the same Mix weights and temperatures, the SHA-256 pinned dev split and no retraining. The proposed 10% target allows nine misses among 94 critical items. Counting abstentions as misses for this calculation required three more correct suggestions. Among missed critical items with accepted type and high or critical as the leading severity, the third largest calibrated critical probability rounded down to the nearest hundredth gave .20. This was a direct rank calculation on dev. No threshold sweep or test access.

1. With that .20 cutoff, allow a critical suggestion on high/critical ambiguity when the type clears its threshold. This also turned an abstention on a medium case into a false critical alert.
2. Keep .20, require an already accepted high suggestion and critical strictly above both low and medium. Keep every other prediction unchanged, including abstentions. Only this second rule is implemented in the candidate. It returns the calibrated probability for critical, with no artificial confidence increase.

| Dev measure | Original | Attempt 1 | Attempt 2 |
|---|---:|---:|---:|
| Critical correct / 94 | 82 | 85 | 85 |
| Critical underestimated / 94 | 11 (11.70%) | 8 (8.51%) | 8 (8.51%) |
| Critical abstentions | 1 | 1 | 1 |
| False critical suggestions | 1 | 6 | 5 |
| Critical precision | 98.80% | 93.41% | 94.44% |
| Severity shown / 450 labelled | 442 | 443 | 442 |
| Severity shown / 500 total | 443 | 444 | 443 |
| Severity correct / 450 labelled | 405 | 405 | 405 |
| Severity macro-F1 (four levels) | .90925 | .90766 | .90891 |

Attempt 2 changed seven high suggestions to critical. Three were critical, three high and one medium. Zero changes to the set of covered messages. Type and location remained 492/500 and 428/500 exact. Including the critical abstention gives 9/94 missed (9.57%). The four extra false alarms and lower critical precision remain material. These dev rows determined the cutoff, so independent performance remains unknown.

Original bundle preserved. Local candidate `AI_MODELS_DIR/nlp/istigaba-incident@s8b-camelbert-mix-v1-critical-dev` uses the same hashed files and adds `thresholds.critical=0.20` alongside .45 for type and .50 for severity. Aggregate evidence in `AI_MODELS_DIR/s8b-runs/s8b-camelbert-mix-v1/critical-dev-final.json`. Neither version activated. Optimization stopped at two attempts.
