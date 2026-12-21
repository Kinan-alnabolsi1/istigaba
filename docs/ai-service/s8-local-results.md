# S8 local development evidence

21 December 2026 · Track A · [Expo demonstration](s8-expo-demo.md) · [Frozen classification results](gp7-results.md)

## Paired speech and extraction

The [local evaluator](../../apps/ai-service/eval/speech/paired_local.py) used 12 reference/audio pairs from the approved academic SYRA **development** pool. No held-out recordings or restricted classification files were opened. The two pinned development inventories cover shards 2 and 3 and the concatenation map. The selector excluded the benchmark IDs and all their constituent clips, then ranked the remainder by SHA-256 with a fixed prefix. It took four clips in each range of 4–9, 12–18 and 24–34 seconds, for 202.129 seconds total. It reserved a separate short clip for the API rehearsal.

The pairs are independent of the 72-configuration matrix at clip level. Speaker and episode independence cannot be verified. The source is shared with the development benchmark. The earlier single development smoke did not record an ID in the handoff, so overlap with that smoke is unknown. These are podcast transcripts with no reference incident labels. They support a transcription and consistency check only.

The existing large-v3 Arabic decoder used CUDA FP16, beam 5 and VAD. Frozen Attempt 2 used CPU ONNX. Each clip went through authenticated local transcription and extraction. Its reference went through the same extraction route separately. Only WER/CER used M-WER normalization. No threshold, calibration or weight changes followed.

| Measure | Local result |
|---|---:|
| Normalized corpus WER | 30.52% |
| Normalized corpus CER | 16.41% |
| No speech returned | 0/12 |
| Transcribe + extract P50 / P95 / maximum | 2.400 / 4.439 / 4.462 s |
| Reference extraction P50 / P95 / maximum | 44 / 82 / 84 ms |
| Voice processing time divided by audio duration | 0.150 |

| Output | Equal across paired inputs | Both withheld | Both shown | Equal and shown |
|---|---:|---:|---:|---:|
| Incident type | 10/12 | 9 | 1 | 1 |
| Severity | 9/12 | 8 | 3 | 1 |
| Location span | 8/12 | 6 | 4 | 2 |

Shared abstentions account for most agreements. The sample cannot estimate emergency-case accuracy, critical recall or a production latency percentile. Local timings include the in-process HTTP routes after model startup, with sequential requests on an RTX 4050 laptop. They exclude recording time, the device, network, Laravel, review and dispatch.

Aggregate-only output remains outside Git at `AI_DATA_DIR/s8-local-paired-v1.json`. The ordered audio and reference fingerprint is `c9ef281e247d20aa71d1fe7cee20748a8d2ebf1729582bc82da64719d92b5a70`. Reuse this result. No recordings, examples or per-item predictions belong in Git or the presentation.

## Citizen to dispatcher rehearsal

[LocalAssistantFlowTest](../../apps/api/tests/Feature/AiDrafts/LocalAssistantFlowTest.php) used real Laravel routes, authentication, local PostgreSQL test transactions, FFprobe, the loopback inference service and the frozen bundles. One original text fixture and one 7.332-second development recording converted locally to AAC/M4A exercised the same API shape as the citizen application. Both drafts were reviewed and replaced with an explicitly fictional description, type, severity and location before anonymous confirmation. No recording was used as evidence of a real incident.

| Path | Draft creation | First confirmation |
|---|---:|---:|
| Text | 1,237.8 ms | 70.0 ms |
| Voice | 3,484.2 ms | 21.7 ms |

Each timing is one Laravel test-kernel request including the applicable service calls. No claim about mobile wall-clock performance follows. Both flows passed 101 assertions together. The test verified review before report creation, dispatcher exclusion from drafts, one report on repeated confirmation, dispatcher list and detail access, edited content, anonymity, and cleanup. Test transactions rolled back and no temporary audio remained.

The live rehearsal intercepted the internal report event. A subsequent fixture regression check ran the actual listener and intercepted the broadcast queue. It verified one anonymous `report.created` on `private-operations` and checked for source text, identity and model metadata leaks. The launcher also checked the Reverb handshake. A live Expo-to-browser event remains a device demonstration step.

## Traceability and remaining evidence

| Requirement | Evidence |
|---|---|
| FR-013, FR-014 | Text and multipart M4A create, real media probe and local Whisper, [pairing tests](../../apps/ai-service/tests/test_paired_local.py) |
| FR-015, FR-016 | Frozen ONNX extractor, review, corrections, pending state and restricted draft access |
| FR-017, FR-018 | Idempotent confirmation, dispatcher projection, queue privacy, ephemeral audio and existing privacy suite |
| NFR-014 | Loopback-only AI, ephemeral key, redacted diagnostics and [launcher tests](../../scripts/s8-demo.test.mjs) |
| NFR-003, NFR-005 | Open. Production-class host, device timing and independent labelled incident speech evidence remain unavailable. |

No additional GP-7 runs, training or selection. The [S8 decision register](../plans/S8.md) still governs any future deployment. Local process switches expire at shutdown.
