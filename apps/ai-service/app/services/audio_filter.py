"""Optional in-memory input processing for the local Android trial."""

from pathlib import Path
from typing import Any


def prepare_audio(path: Path) -> Any:
    from faster_whisper.audio import decode_audio  # noqa: PLC0415 - inference environment

    return reduce_noise(decode_audio(str(path), sampling_rate=16_000))


def reduce_noise(audio: Any) -> Any:
    """Attenuate persistent background energy. Never trim or select speakers."""
    import numpy as np  # noqa: PLC0415 - inference environment

    # 40 ms frames at 16 kHz. Short clips have too few frames to estimate a floor.
    size, hop = 640, 320
    if audio.size < 16_000 or audio.size > 60 * 16_000:
        return audio
    padded = np.pad(audio, (hop, hop + (-audio.size % hop)))
    frames = np.lib.stride_tricks.sliding_window_view(padded, size)[::hop]
    # The squared, half-overlapping windows sum to one, including both edges.
    window = np.sqrt(np.hanning(size + 1)[:-1]).astype(np.float32)
    spectrum = np.fft.rfft(frames * window)
    magnitude = np.abs(spectrum)
    floor = np.percentile(magnitude, 10, axis=0)
    # Limit stationary attenuation to 6 dB in the speech band. Roll off sub-100 Hz rumble.
    gain = np.maximum(0.5, 1 - floor / np.maximum(magnitude, 1e-8))
    gain[:, :4] *= (0.0, 0.15, 0.35, 0.75)
    filtered = np.fft.irfft(spectrum * gain) * window
    output = np.zeros_like(padded)
    for index, frame in enumerate(filtered):
        start = index * hop
        output[start : start + size] += frame
    return np.clip(output[hop : hop + audio.size], -1.0, 1.0)
