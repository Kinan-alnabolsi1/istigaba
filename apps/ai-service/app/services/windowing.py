"""Sliding windows over model tokens (L-2): long input is covered in full, never truncated.

The window size is the model's trained length (fixed in B6); the overlap is 25 %.
The last window always reaches the end of the input.
"""

from collections.abc import Sequence


def make_windows[T](tokens: Sequence[T], size: int, overlap: float = 0.25) -> list[Sequence[T]]:
    if size < 1 or not 0.0 <= overlap < 1.0:
        raise ValueError("window size must be >= 1 and overlap in [0, 1)")
    if not tokens:
        return []
    if len(tokens) <= size:
        return [tokens]
    stride = max(1, size - int(size * overlap))
    starts = list(range(0, len(tokens) - size + 1, stride))
    if starts[-1] + size < len(tokens):
        starts.append(len(tokens) - size)
    return [tokens[start : start + size] for start in starts]
