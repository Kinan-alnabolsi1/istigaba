"""Label vocabularies and span alignment shared by training, export and evaluation (stdlib only).

Type: the 12 FR-008 slugs + ``no_type`` (C1). Severity: 4 levels; ``insufficient`` (and every
``no_type`` row) is not trained on (ignored in the loss) and is predicted as null via thresholds
later (C6). Location: BIO tags over tokens, decoded back to a substring of the input (LOC-1).
"""

from __future__ import annotations

from collections.abc import Sequence

from training.fixture import LABELS_SEVERITY, LABELS_TYPE

TYPE_LABELS: tuple[str, ...] = (*LABELS_TYPE, "no_type")
SEVERITY_LABELS: tuple[str, ...] = LABELS_SEVERITY
SPAN_TAGS: tuple[str, ...] = ("O", "B", "I")
IGNORE = -100


def type_id(label: str) -> int:
    return TYPE_LABELS.index(label)


def severity_id(label: str | None, type_label: str) -> int:
    if type_label == "no_type" or label is None or label not in SEVERITY_LABELS:
        return IGNORE
    return SEVERITY_LABELS.index(label)


def char_span(text: str, span: str | None) -> tuple[int, int] | None:
    if not span:
        return None
    start = text.find(span)
    return None if start < 0 else (start, start + len(span))


def bio_tags(offsets: Sequence[tuple[int, int]], span: tuple[int, int] | None) -> list[int]:
    """Tag ids per token; special/padding tokens (offset (0, 0)) get IGNORE."""
    tags: list[int] = []
    seen = False
    for start, end in offsets:
        if start == end:
            tags.append(IGNORE)
        elif span is not None and start < span[1] and end > span[0]:
            tags.append(2 if seen else 1)
            seen = True
        else:
            tags.append(0)
    return tags


def decode_span(
    text: str, offsets: Sequence[tuple[int, int]], tag_ids: Sequence[int]
) -> str | None:
    """First B(I*) run → the covered substring of ``text`` (never longer than 255 chars)."""
    start = end = None
    for (tok_start, tok_end), tag in zip(offsets, tag_ids, strict=True):
        if tok_start == tok_end:
            continue
        if start is None:
            if tag == 1:
                start, end = tok_start, tok_end
        elif tag == 2:
            end = tok_end
        else:
            break
    if start is None or end is None:
        return None
    value = text[start:end].strip()
    return value if 0 < len(value) <= 255 else None
