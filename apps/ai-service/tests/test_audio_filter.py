"""FR-014 synthetic signal checks in the inference environment. No recordings."""

import unittest
from importlib.util import find_spec

from app.services.audio_filter import reduce_noise


@unittest.skipUnless(find_spec("numpy"), "requires the pinned inference environment")
class AudioFilterTest(unittest.TestCase):
    def test_fr014_stationary_noise_and_quiet_intermittent_signal(self) -> None:
        import numpy as np  # noqa: PLC0415

        t = np.arange(32_107) / 16_000
        hum = 0.08 * np.sin(2 * np.pi * 50 * t)
        fan = 0.02 * np.sin(2 * np.pi * 375 * t)
        quiet = 0.006 * np.sin(2 * np.pi * 1000 * t) * ((t >= 0.7) & (t < 1.3))
        original = (hum + fan + quiet).astype(np.float32)
        result = reduce_noise(original.copy())
        assert result.shape == original.shape
        assert result.dtype == np.float32
        assert np.isfinite(result).all()
        for tone, limit in ((hum, 0.3), (fan, 0.6)):
            assert abs(result @ tone) < limit * abs(original @ tone)
        assert 0.95 < (result @ quiet) / (original @ quiet) < 1.05

    def test_fr014_silence_and_near_limit_edges(self) -> None:
        import numpy as np  # noqa: PLC0415

        for size in (0, 37, 16_000, 59 * 16_000):
            audio = np.zeros(size, dtype=np.float32)
            assert np.array_equal(reduce_noise(audio), audio)
        audio = np.zeros(59 * 16_000, dtype=np.float32)
        audio[0], audio[-1] = 0.5, -0.5
        result = reduce_noise(audio)
        assert result.shape == audio.shape
        assert result[0] > 0.4
        assert result[-1] < -0.4
