# GP-7 local classification evaluation — owner review

2026-12-20 · Track A · FR-016 · NFR-005 · **Historical preparation packet.** The owner subsequently approved all four decisions. Use the [approved classification protocol](test-plan.md) and [ledger](gp7-runs.json).

The owner selected Attempt 2. The candidate is unfrozen. No restricted data or restricted manifest was accessed for this preparation. No evaluation run was requested or consumed by it. No commit, tag, push or activation has been made.

## What is ready

[Draft freeze record](gp7-attempt2.draft.json) · [Training and dev evidence](../plans/S8b-colab-whisper.md#9-execution-log) · [Decision register](../plans/S8.md) · [Synthetic composition and recorded hashes](../plans/S8b-synth.md#172-test-split-frozen-s-9)

The selected bundle is `AI_MODELS_DIR/nlp/istigaba-incident@s8b-camelbert-mix-v1-critical-dev`. Preserve its exact version and bytes. The local manifest SHA-256 is `d3128971d7834adef15d4eacc76a9df65c0fce25f1b8a0f4cba1fbeb7436a1fc`. The draft binds the fine-tuned model, source revision, tokenizer, label order, thresholds, temperatures, normalization, comparison utilities, runtime and working source fingerprints. Current HEAD lacks the candidate code and cannot serve as the freeze commit.

Verified the bundle against the saved Attempt 2 comparison, the step-376 training and export manifests, all bundle checksums and the train/dev hashes. Loaded the CPU ONNX session in the existing inference environment without classifying any items. The runtime uses raw text, the tokenizer's own normalization, length 128 with 31 overlapping content tokens and mean logits. The model uses type/severity temperatures .70/.95 and thresholds .45/.50. An accepted high suggestion with an accepted type becomes critical only if the critical probability is at least .20 and exceeds both low and medium. Score the actual service decisions including nulls. Raw argmax would measure a different policy.

On dev, 8/94 critical items were underestimated and one received no severity. Five false critical suggestions versus one before adjustment remain a safety concern. These figures informed model selection. They cannot establish independent performance.

## Owner decisions still needed

### 1. Classification protocol and tooling

Approve **G-METRICS** (C3 and NFR-005-I) and **G-TESTPLAN** (GP-7 and GP-9 under the existing approved synthetic route) for classification. This releases A8 and the final test-plan document under S8 §§4–5. M-WER was approved on 2026-12-18. The owner has already selected the model, approved the rubric and approved synthetic split generation. No new download or training is proposed.

- **Recommended I-1.** Measure micro accuracy on all 600 items across 12 incident types plus `no_type`. Null is correct only for `no_type`. Require at least 510/600 correct and at least 27/45 correct for **each** incident type. Report the two-sided 95% Wilson interval. I-2 is the alternative if the lower Wilson bound must reach 85% (at least 528/600 without continuity correction), with the same recall guardrail. Choose before any restricted access.
- **GP-9.** Adopt the quotas already in commit `e9520e4801730fb7436f29b6fbb331425223f1d6`, S8b-synth §14.3, and the actual frozen composition in §17.2. The separate evaluation plan is still pending. Preserve this timing in the record. Do not claim the later document was committed before collection. Keep rubric 0.5, the approved dev exception, and isolation by (governorate, place), with the two already documented shared bare names across different governorates disclosed. Report results as synthetic label performance only. Real citizen performance and regional dialect coverage remain unmeasured.
- **C3 reporting.** Use the measurements below, including explicit treatment of abstention. The suggested severity and location targets are separate from the type criterion. Approve them as reporting benchmarks or leave them descriptive. They are not required for an I-1 type result and do not authorize activation.

### 2. Local freeze and audit history

Authorize **local, explicit-path Track A commits** for the approved plan, code and evaluator, expected dataset hashes from the existing record, freeze evidence and aggregate run log. Authorize an **annotated local tag** on the exact code commit, proposed `s8b-gp7-syr-synth-v1-mix-a2`. No push. Do not include any model, example, recording, environment file, cache or secret.

### 3. Restricted access for one run only

Choose the custodian (U-14). The owner can execute the reviewed script locally, or explicitly authorize Codex to run it locally. Authorize the restricted integrity and leakage checks and **one** aggregate-only classification run after the freeze and G-GOLD prerequisites pass. GP-7 allows at most three runs per dataset version across all candidates. Confirm prior usage against the run history before assigning a number. Do not assume a fresh budget from an absent log. No automatic retries, row inspection, tuning on test errors, supplementary evaluation, cloud transfer, speech run or deployment.

## Proposed scoring details

| Output | Aggregate report |
|---|---|
| Type | Report I-1 or I-2, balanced accuracy across 13 classes, macro-F1 across 12 types, 13 × 13 counts, per-class precision/recall/F1 and per-governorate accuracy with Wilson intervals. Governorate results are descriptive. |
| Severity | Use 540 level-labelled items. Count nulls as misses for accuracy and recall. Include a 4 × 4 matrix plus null totals by true level. Calculate quadratic-weighted κ and ordinal MAE on returned levels with their denominator. Report underestimation overall and among 113 critical cases, critical abstentions, combined misses, false critical alerts, precision and recall. Score the 60 insufficient items for abstention separately. |
| Location | Report exact source-span text match including absent spans, presence precision/recall, micro token precision/recall/F1 using multiset overlap per message with frozen non-folded tokens and zero token credit for absent pairs. Gazetteer validation is descriptive only. |
| Abstention | Per head report coverage over all rows and labelled rows, accuracy on suggestions, false abstention rate and abstention precision. Include counts, use undefined for zero denominators, and never search thresholds during this run. |

For review, feasibility §5.7 proposes severity κ ≥ .70, critical underestimation ≤ 10% (at most 11/113) and location token-F1 ≥ .75. Show the critical rate including abstentions alongside underestimation so withholding severity cannot obscure misses. Use unrounded values for decisions. Report a synthetic criterion result separately from production acceptance.

## Execution sequence after authorization

1. Implement the gated evaluator and finalize the versioned test plan. Test with fixtures for nulls, class ordering, threshold boundaries, Wilson cutoffs, ordinal metrics, span overlap, duplicate detection, failing hashes, redacted errors and exhausted budgets. Rehearse the identical service postprocessing on permitted inputs only. Keep the full evaluation offline and in process.
2. Check the intended source diff and local Git state. Commit the reviewed code, evaluator, approved protocol and expected split hashes with explicit paths. Bind that immutable commit and the final evaluator and plan digests in a new freeze record. Tag the code commit with the freeze record digest and commit the record separately to avoid a self-referential hash. Verify the tag, locks and candidate files. No edits to the frozen inputs.
3. After explicit restricted permission, compare the file and split-manifest hashes to the committed expectations. Verify the actual quotas including hard-tag counts against the original frozen aggregate record. The draft leaves those counts unset because §17.2 reports the larger pre-selection pool by tag. Confirm disjoint IDs, seeds, variants, held-out place pairs and roles, no exact overlap and zero folded token-set Jaccard ≥ .8 within test or against train/dev. Stop on any discrepancy without revealing examples or changing the dataset.
4. Confirm G-GOLD, custodian authorization and remaining budget. Reserve one attempt before scoring. Require 600 valid outputs, suppress per-row logs and traces, and stop on any failure. Record an interrupted attempt and obtain a decision before any retry. Release aggregate metrics only.
5. Append date, custodian, run number, tag and code commit, candidate and freeze digests, dataset and protocol digests, counts, checks, metrics, limitations and verdict to the local committed run log. No per-item predictions, identifiers, excerpts or original inputs. G-HOST-TEST, G-ACTIVATE and all production actions remain outside this authorization.
