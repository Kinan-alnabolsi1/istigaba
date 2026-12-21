# S8 synthetic labelling guide · rubric v0.5

**Record of the completed dataset.** The owner closed C4 on 17 December 2026. The full authoritative rubric is [S8 AI feasibility §5.8](../plans/S8-ai-feasibility.md). See [S8b synthesis §§5, 12 and 16](../plans/S8b-synth.md) for the approved decisions and frozen handling of exceptions. This guide does not authorize relabelling or new collection.

1. Use only information in the message. Select one of the twelve FR-008 incident types or `no_type`. Never infer SOS. Use the rubric's primary incident rules for competing events. Respect negation, uncertainty, timing and resolved events.
2. Use the type-specific anchors and injury floor in §5.8. The ordered levels are low, medium, high and critical. `insufficient` marks absent reliable severity and maps to a withheld suggestion. It is never a fifth level. Unspecified injury uses medium before applicable escalation. Follow the approved illness, injury and theft cases in §§12 and 16.3.
3. Explicit hedged evidence for the next level can raise severity. Lack of information alone does not. Resolved events without injury use medium for stated substantial damage and low otherwise. Apply at most one eligible escalation to evidence-based levels. Do not reuse evidence already counted, infer age from kinship or escalate a default or resolved no-harm level.
4. Select the original location span with its attached preposition and at most one adjacent landmark phrase. Preserve original spelling. Keep a missing span null. Coordinates come only from a separately supplied device point at confirmation.
5. The description is the author's safely cleaned text. It has no generated label. An operator receives only the reviewed description and permitted report fields after confirmation.

## Blind verification and custody

The generator used scenario cards. A fresh verifier received shuffled texts, opaque IDs and rubric definitions only. A kept item required matching type and severity. For a seeded place, the returned span had to contain the place. Otherwise both spans had to be absent or meet the approved token F1 threshold of 0.5. Disagreements were dropped. No verifier relabelling, cross-split movement or post-evaluation exclusions.

The frozen split sizes are 3,000 train, 500 development and 600 restricted. See [the B3 run record](../plans/S8b-synth.md) §17 for the development exception, provenance, checks and selection hashes. Supplementary examples are excluded. Split isolation and the [single completed evaluation](gp7-results.md) stand. Keep all items and identifiers outside source control. Human recruitment, consent templates and an annotation platform were superseded by the approved synthetic route.
