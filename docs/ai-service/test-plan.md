# S8 classification test plan v1 — GP-7 / GP-9

Approved by the owner on 2026-12-20 for Track A [FR-016, NFR-005, NFR-014]. Supersedes the pending decisions in [the preparation packet](gp7-readiness.md). Custodian for the single authorized local run is Codex. No cloud evaluation, push, production activation, speech evaluation or host acceptance is authorized by this plan.

## Scope and provenance

Use the frozen synthetic Syrian-dialect split `syr-synth-v1`, rubric v0.5. The quotas were recorded in commit `e9520e4801730fb7436f29b6fbb331425223f1d6` (S8b-synth §14.3). This evaluation protocol was approved after collection and before restricted evaluation. The actual composition and expected file hashes are preserved in [the input record](gp7-attempt2.draft.json) and S8b-synth §17.2. The tag and [freeze record](gp7-attempt2.freeze.json) bind the code, approved plan, candidate and initial ledger. Never treat the draft alone as authority to run.

The 600 test messages comprise 45 for each of 12 incident types and 60 no-type items. Severity counts are 113 critical, 144 high, 145 medium, 138 low and 60 insufficient. Each governorate contributes 43 except Suwayda and Tartus with 42 each. The blind verifier kept messages whose labels matched seeded scenarios. This selection can favor unambiguous examples. Synthetic performance measures label consistency on this fixed mix. It does not establish regional dialect coverage, real-report accuracy, emergency-call performance or safety in deployment. Keep the supplementary set excluded.

## Candidate and checks before inference

Use CAMeLBERT-Mix step 376, Attempt 2, version `s8b-camelbert-mix-v1-critical-dev`. Preserve the model directory unchanged. Use the service tokenizer and postprocessing, including the 48-window bound. The 128-token windows overlap by 31 content tokens. Mean logits, type and severity temperatures .70 and .95, and thresholds .45 and .50 are fixed. For an already accepted high severity and accepted type, promote to critical only when its probability reaches .20 and strictly exceeds both low and medium. Return that actual probability. Do not revisit development decisions.

1. Confirm the annotated tag points at the exact code commit and its message pins the freeze digest. Check approved plan, input record, initial ledger, source, locked runtime, candidate hashes and CPU loading. No test data enters model loading.
2. Validate each split's saved metadata, seed, partition, SHA-256 inventory, selected-file bytes, selection counts, type, region and severity quotas. Only dev has the approved single escalated health-hazard shortfall. Reject shared IDs, unauthorized variants, held-out roles outside test, and any place outside its partition. Place identity includes governorate. Two bare names recur across different governorates as disclosed before evaluation.
3. Reject any exact overlap or folded token-set Jaccard ≥ .80 within test or against train/dev. Follow B3 textnorm v2.4, NFC, diacritic and tatweel removal, alef and digit normalization, punctuation stripping, lowercase and extra Arabic letter folding for duplicate checks only.
4. The original split summary omits selected hard-tag totals. Record unique hard items and counts by tag directly from the hash-bound final selection before scoring. Counts for the larger verified pool cannot substitute. Keep all accepted test items.
5. Check the history and three-run ceiling per frozen version. No previous restricted classification run is recorded in the handoff, local history or output locations. This approval covers run 1 only. Reserve atomically outside Git before scoring. Any precondition failure stops execution. An interrupted scoring attempt retains the reservation and requires owner review. No automatic retry or alternate model.

## Metrics and decision rules

Score each message exactly once offline. Use the same extraction response as the service. Require all 600 valid responses. Store only aggregates. Use full precision for comparisons. Report undefined ratios as null. Confusion matrices are gold rows by predicted columns in the label order recorded with each matrix.

- **Type (I-1)** requires at least 510/600 correct and at least 27/45 recalled for every incident type. Map a null suggestion to `no_type`. Report 13-way micro accuracy, two-sided 95% Wilson intervals without continuity correction, 13-class mean recall, 12-type macro-F1, each class's precision, recall and F1, the 13 × 13 matrix and descriptive governorate accuracy with Wilson intervals. Only the point estimate and per-type recall guardrail determine I-1.
- **Severity** uses the 540 labelled items. Count nulls as misses for accuracy and recall. Report four-level macro-F1, a 4 × 4 matrix plus withheld counts by true level, quadratic-weighted κ and ordinal MAE on returned levels. Report underestimation overall and on true critical cases, critical abstentions, combined misses, false alerts, precision and recall. The independent benchmarks are κ ≥ .70 and at most 11 underestimates among 113 critical items (≤ 10%). Report the rate including abstentions alongside the benchmark.
- **Location** uses exact source substring equality including absent pairs, presence precision/recall, and micro token precision, recall and F1 using per-message multiset overlap on non-folded normalized tokens. Absent pairs contribute no token credit. Require token F1 ≥ .75. Report normalized whole-span matches against gazetteer v2 names descriptively only.
- **Abstention** reports per-output coverage overall and on labelled items, accuracy among returned suggestions, false abstentions among labelled items and precision among abstentions. No-type, insufficient and absent location are the respective null targets. Do not fit a curve on restricted data.

Report each benchmark separately. A synthetic I-1 pass alone cannot authorize activation or assert real-world NFR-005 compliance.

## Custody and audit

The one-shot entry point is `python -B -m eval.gp7 --run-once` from `apps/ai-service` in the pinned local inference environment. After completion this command must refuse replay. Never log messages, row identifiers, examples, individual scores or tracebacks. Keep the external reservation and append only aggregate checks, verdicts, digests, run number, date and custodian to the committed [run ledger](gp7-runs.json) and its referenced report. No test-driven calibration, retraining, example review or model selection. A new run requires a fresh explicit decision under GP-7.
