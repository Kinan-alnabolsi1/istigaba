# S8b B8 Whisper benchmark (local RTX 4050, 2026-12-19/20) [FR-013, FR-014, NFR-003]

Aggregates only, no transcripts or audio. Data: **SYRA — Syrian Arabic Speech Dataset for ASR & TTS** (`Overtech/syrian-arabic-speech-dataset`, revision `caefe540a784…`), used under the SYRA Research Dataset License v1.0 (accepted by the owner 2026-12-18) for academic evaluation, local only. Tooling: `apps/ai-service/eval/speech/` (run `bench.py`, run id `run-20261219`). Environments and licenses: `docs/ai-service/compat-report-s8b.md`. Route C-1: frozen SYRA dev and held-out subsets, no external participants, **no emergency-call validation claimed**.

## 1. Data

| Subset | Clips | Hours | Source | Use |
|---|---:|---:|---|---|
| Dev | 409 | 2.00 | podcast, shards 2–3 | Pool for the dev-bench clips |
| Dev-bench | 24 | ≈ 0.18 | 6 clips each at ≈ 5 / 15 / 30 s from dev; 6 **constructed** ≈ 60 s clips (2–4 consecutive dev clips joined, 56.7–65.8 s) | Every configuration of the matrix |
| Held-out test | 442 | 2.00 | podcast, shards 21–22 | Selected configuration only, run once |
| Cross-source test | 249 | 1.34 | Lahgtna (never in dev) | Selected configuration only, run once |
| Non-speech | 6 | — | synthetic silence, white noise, a 0.5 s clip | Hallucination rate |

Seed 20261218; no clip id appears in more than one subset.

## 2. Matrix (72 configurations, all completed)

Models large-v3-turbo / large-v3 / medium × {CUDA float16, CUDA int8_float16, CPU int8 (12 threads)} × beam {1, 5} × VAD on/off × language forced `ar` / auto-detect; `condition_on_previous_text=False`. Each configuration runs in its own process.

- **Out of memory: none.** Peak GPU memory (whole device, incl. desktop) 1.2–3.9 GB; large-v3 float16 ≈ 3.6–3.9 GB, turbo int8_float16 ≈ 1.2–1.4 GB.
- **Best dev-bench WER (normalized, M-WER):** large-v3 CUDA float16 beam 5 + VAD, **0.324** (CER 0.147) with `ar` or auto; best turbo 0.358 (no VAD) / 0.366 (VAD); best medium 0.393 (CPU).
- **60 s latency P95 (GPU):** turbo ≈ 2.0–2.6 s; large-v3 ≈ 7–14 s. All GPU configurations fit the 18 s allocation (S8.md §3.6, diagnostic here).
- **CPU int8:** large-v3 60 s P95 44–91 s (RTF ≈ 0.6–1.1); turbo 20–37 s; medium 28–62 s. **No CPU configuration fits 18 s** on this laptop.
- **Hallucination on non-speech:** every configuration **without VAD** produced text on 67–100 % of the non-speech clips; **with VAD, 0 %** in all 36 configurations.
- Beam 5 beats beam 1 by about 1–3 WER points at roughly 1.5–2× latency on GPU. `ar` and auto-detect give the same WER on this data.

## 3. Selection (dev only)

Rule (`bench.select_config`): lowest dev-bench WER whose 60 s P95 ≤ 18 s; ties within 0.5 WER points prefer forced `ar` (A-3), then the lower P95. **Selected: large-v3, CUDA float16, beam 5, VAD on, language `ar`** (dev-bench WER 0.324, 60 s P95 13.1 s).
Note: the first report's tie-break was latency only and picked the auto-detect twin (same WER, P95 10.8 s vs 13.1 s). The gap is within this laptop's run-to-run noise, so the tie-break was revised on 2026-12-20, before the held-out run, to prefer forced `ar`. This is recorded as a change made after seeing dev results.

## 4. Held-out results (one run, selected configuration)

| Subset | WER | CER | WER raw | CER raw | Critical-term recall | Inserted-content rate | Latency P50 / P95 / max | RTF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Held-out podcast (442 clips, 2.0 h) | **0.299** | 0.145 | 0.430 | 0.197 | 0.70 (7/10 terms) | 0.31 | 2.5 / 5.3 / 29.9 s | 0.18 |
| Cross-source Lahgtna (249 clips, 1.34 h) | **0.326** | 0.185 | 0.450 | 0.225 | 0.89 (8/9 terms) | 0.34 | 3.0 / 5.1 / 27.9 s | 0.16 |

## 5. Concurrency (selected configuration, 30 s dev clips, one model, 4 workers)

| Concurrent requests | Requests | Wall time | Latency P50 / P95 | Throughput vs serial |
|---:|---:|---:|---:|---|
| 1 | 4 | 17.6 s | 4.6 / 5.7 s | — |
| 2 | 4 | 14.8 s | 7.4 / 8.9 s | ≈ 1.2× |
| 4 | 8 | 33.1 s | 15.6 / 21.8 s | ≈ 1.1× |

The 6 GB GPU serves about one transcription at a time; parallel requests mostly queue. This supports the bounded queue + 503 `busy` design (L-4).

## 6. Limitations (read before citing)

- **Not emergency speech.** SYRA is podcast and broadcast-style Syrian speech; no emergency-call audio, no noisy street or phone-at-distance conditions. Critical-term recall rests on only 10 and 9 term occurrences.
- **No speaker or episode metadata** in SYRA (speaker_id is blank for every row). Dev and held-out come from distant shard blocks of one podcast source; recurring speakers (e.g. hosts) may appear in both. Only the Lahgtna subset is source-disjoint.
- **60 s clips are constructed** by joining consecutive dev clips (SYRA has 9 clips ≥ 50 s in total, none in the dev shards).
- **Reference quality is unknown**: SYRA's transcripts carry no production method or warranty. Raw WER is about 13 points higher than normalized WER (spelling and hamza variants).
- **Inserted-content rate** (≥ 3 consecutive hypothesis words absent from the reference) also counts runs of substitutions, so at WER ≈ 0.3 it overstates true insertions; the non-speech rate is the cleaner hallucination measure.
- **Timing noise:** a laptop GPU shared with the desktop. Two configurations stalled once (P95 in the thousands of seconds) and were rerun alone; the reruns are reported. Peak RAM was not recorded in the matrix (a sampling bug, fixed afterwards).
- **Diagnostic only for NFR-003**: acceptance is end-to-end on the production-class host (B10). Production without a GPU would need a different configuration (no CPU configuration met 18 s here).
- Only the decoding settings were varied; no fine-tuning (feasibility §6.5).
