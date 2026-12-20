# GP-7 classification results · CAMeLBERT-Mix Attempt 2

Track A · S8b B9 · FR-015, FR-016, NFR-005, NFR-014 · 2026-12-21 local

**Attempt 2 passed I-1 and the three separate benchmarks** on the frozen 600-message synthetic split. It detected 102 of 113 critical incidents. Nine received lower severity and two received no severity. The inclusive miss rate was 11/113 (9.73%). There were 10 false critical suggestions among severity-labelled items.

| Approved decision | Threshold | Run 1 | Verdict |
|---|---|---|---|
| I-1 incident type | ≥510/600 overall and ≥27/45 for every incident type | 584/600 (97.33%), minimum 42/45 (93.33%) | Pass |
| Critical underestimation | ≤11/113 (≤10%) | 9/113 (7.96%) | Pass |
| Severity agreement | Quadratic-weighted κ ≥0.70 | 0.9462 on 528 returned levels | Pass |
| Location | Micro token F1 ≥0.75 | 0.9475 | Pass |

## Coverage and errors

- **Type.** The 95% Wilson interval for accuracy was 95.71–98.35%. Balanced accuracy across 13 classes was 97.39%. Macro-F1 across 12 incident types was 0.9769. The model correctly withheld a type on 57 of 60 no-type messages.
- **Severity.** Accuracy was 482/540 (89.26%, Wilson 95% interval 86.36–91.60%). Twelve abstentions counted as misses. Four-level macro-F1 was 0.9033. Mean absolute error was 0.1004 levels on returned suggestions. Underestimation occurred on 21/540 labelled messages. Critical precision was 91.07% and recall was 90.27%.
- **Location.** Exact matches including absent pairs totalled 540/600 (90%). Token precision was 96.92% and recall 92.68%. Only 2/513 returned spans matched a complete normalized gazetteer name. Token overlap measures extraction quality and does not establish geographic accuracy.

| Output | Returned on all messages | Returned when labelled | Correct among returned |
|---|---:|---:|---:|
| Type | 539/600 (89.83%) | 536/540 (99.26%) | 527/539 (97.77%) |
| Severity | 531/600 (88.50%) | 528/540 (97.78%) | 482/531 (90.77%) |
| Location | 513/600 (85.50%) | 507/526 (96.39%) | 472/513 (92.01%) |

The [aggregate report](gp7-syr-synth-v1-run-1.json) contains both confusion matrices, per-class metrics, descriptive governorate results and abstention statistics. The fixed mix and blind label-agreement filter may favor clearer examples. These results cannot establish real-report accuracy, dialect coverage, emergency speech performance or production safety. NFR-005 and NFR-003 remain open.

## Custody and reproducibility

The owner approved the [protocol](test-plan.md) on 2026-12-20. Codex executed run 1 at 21:01 UTC on December 20 (December 21 local). The [freeze](gp7-attempt2.freeze.json) binds the initial ledger, plan, candidate, runtime and code at `6f37e6bd26cb8f7c30e5dd369627b6eca7ed9982`. The local annotated tag `s8b-gp7-syr-synth-v1-mix-a2` pins the freeze digest. All selection and calibration used development evidence before the freeze.

Preflight passed for split hashes and quotas, the approved dev exception, IDs, roles, variants and place partitions. There were zero exact or near duplicates under the protocol. The local reservation recorded the hard-tag counts for 209 selected messages before scoring. All 600 responses were scored once locally with the frozen CPU runtime. The [run ledger](gp7-runs.json) records the report digest and independent verdicts. Post-run verification reconciled the saved aggregates with the reservation and freeze without opening examples.

**No further runs are authorized.** Keep the reservation and original artifacts. Do not use test results for model selection, thresholds, training or individual error analysis. Speech, paired end-to-end evaluation, host acceptance and activation remain separate.
