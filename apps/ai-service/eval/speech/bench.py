"""S8b B8 Whisper benchmark (feasibility §6.4), local RTX 4050 only (owner 2026-12-18).

Subcommands (speech-bench venv, run from ``apps/ai-service``):
  subsets   build the frozen SYRA dev and held-out test subsets from the metadata
  extract   write the subset rows (audio bytes + reference) from the downloaded shards
  matrix    run every configuration on the bounded dev-bench clips (resumable per config)
  concur    1 / 2 / 4 concurrent requests for one configuration
  heldout   run one selected configuration once on the held-out test subset
  one       (internal) run a single configuration in its own process
  report    rescore every configuration from its hypotheses; ``summary.json`` + selection

Data lives in ``AI_DATA_DIR/speech-syra`` and ``AI_DATA_DIR/speech-bench`` (outside git, never
uploaded). Audio is decoded from a temp file removed in ``finally``. Nothing is logged except
configuration names, counts and timings.
"""

from __future__ import annotations

import argparse
import ctypes
import itertools
import json
import os
import random
import subprocess
import sys
import threading
import time
from collections.abc import Iterator, Sequence
from concurrent.futures import ThreadPoolExecutor
from ctypes import wintypes
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from eval.speech.normalize import normalize_text
from eval.speech.stats import latency_summary
from eval.speech.subsets import take_bounded
from eval.speech.tempaudio import temp_audio_file
from eval.speech.wer import corpus_cer, corpus_wer

DATA = Path(os.environ.get("AI_DATA_DIR", str(Path.home() / "istigaba-ai-data")))
MODELS = Path(os.environ.get("AI_MODELS_DIR", str(Path.home() / "istigaba-models")))
SYRA = DATA / "speech-syra"
BENCH = DATA / "speech-bench"

MODEL_DIRS = {
    "large-v3-turbo": "faster-whisper-large-v3-turbo@0a363e9161cb",
    "large-v3": "faster-whisper-large-v3@edaa852ec7e1",
    "medium": "faster-whisper-medium@08e178d48790",
}
# Length buckets (seconds) for the 5 / 15 / 30 / 60 s points of §6.4.
BUCKETS = {"5s": (3.0, 7.5), "15s": (12.0, 18.0), "30s": (26.0, 34.0), "60s": (50.0, 66.6)}
CLIPS_PER_BUCKET = 6
CRITICAL_TERMS = (
    "حريق",
    "دخان",
    "غاز",
    "اختناق",
    "نزيف",
    "مغمى",
    "حادث",
    "سرقة",
    "مفقود",
    "اسعاف",
    "مشفى",
    "نار",
)


@dataclass(frozen=True)
class Config:
    model: str
    device: str
    compute_type: str
    beam_size: int
    vad_filter: bool
    language: str | None  # "ar" or None (auto-detect)

    @property
    def key(self) -> str:
        lang = self.language or "auto"
        vad = "vad" if self.vad_filter else "novad"
        return f"{self.model}|{self.device}-{self.compute_type}|b{self.beam_size}|{vad}|{lang}"


def all_configs() -> list[Config]:
    devices = [("cuda", "float16"), ("cuda", "int8_float16"), ("cpu", "int8")]
    configs = []
    for model, (device, compute), beam, vad, lang in itertools.product(
        MODEL_DIRS, devices, (1, 5), (True, False), ("ar", None)
    ):
        configs.append(Config(model, device, compute, beam, vad, lang))
    return configs


# --- memory sampling -------------------------------------------------------------------------


class _Counters(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def peak_rss_mb() -> float:
    if sys.platform != "win32":
        return 0.0
    counters = _Counters()
    counters.cb = ctypes.sizeof(_Counters)
    get_process = ctypes.windll.kernel32.GetCurrentProcess
    get_process.restype = wintypes.HANDLE
    get_info = ctypes.windll.psapi.GetProcessMemoryInfo
    get_info.argtypes = [wintypes.HANDLE, ctypes.POINTER(_Counters), wintypes.DWORD]
    get_info.restype = wintypes.BOOL
    if not get_info(get_process(), ctypes.byref(counters), counters.cb):
        return 0.0
    return float(counters.PeakWorkingSetSize) / 2**20


class VramSampler:
    """Samples used GPU memory with nvidia-smi every 0.25 s; reports the peak in MiB."""

    def __init__(self) -> None:
        self.peak = 0.0
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                out = subprocess.run(
                    ["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],  # noqa: S607
                    capture_output=True,
                    text=True,
                    timeout=5,
                    check=False,
                )
                self.peak = max(self.peak, float(out.stdout.strip().splitlines()[0]))
            except (OSError, ValueError, IndexError, subprocess.SubprocessError):
                pass
            self._stop.wait(0.25)

    def __enter__(self) -> VramSampler:
        self._thread.start()
        return self

    def __exit__(self, *_: object) -> None:
        self._stop.set()
        self._thread.join()


def baseline_vram_mb() -> float:
    with VramSampler() as sampler:
        time.sleep(1.0)
    return sampler.peak


# --- data ------------------------------------------------------------------------------------


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]


def write_jsonl(path: Path, rows: Sequence[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    tmp.replace(path)


def cmd_subsets(args: argparse.Namespace) -> None:
    """SYRA has no speaker or episode metadata and one dominant source (podcast, sequential ids).
    Dev and held-out test therefore come from distant, disjoint shard blocks; the second source
    (Lahgtna) is a separate cross-source held-out set never seen in dev."""
    rows = [r for p in sorted((SYRA / "meta").glob("shard-*.jsonl")) for r in read_jsonl(p)]
    podcast = [r for r in rows if r["source"] == args.main_source]
    other = [r for r in rows if r["source"] != args.main_source]
    rng = random.Random(args.seed)
    dev = take_bounded(
        [r for r in podcast if r["shard"] in args.dev_shards], args.dev_hours * 3600, rng
    )
    test = take_bounded(
        [r for r in podcast if r["shard"] in args.test_shards], args.test_hours * 3600, rng
    )
    cross = sorted(other, key=lambda r: str(r["id"]))
    for name, subset in (("dev", dev), ("test-heldout", test), ("test-crosssource", cross)):
        write_jsonl(SYRA / "subsets" / f"{name}.jsonl", subset)
    dev_ids = {r["id"] for r in dev}
    frozen = {
        "seed": args.seed,
        "revision": "caefe540a784514f11677093075894cb8e79f298",
        "dev_shards": args.dev_shards,
        "test_shards": args.test_shards,
        "subsets": {
            name: {
                "n": len(sub),
                "hours": sum(r["duration"] for r in sub) / 3600,
                "sources": sorted({r["source"] for r in sub}),
            }
            for name, sub in (("dev", dev), ("test-heldout", test), ("test-crosssource", cross))
        },
        "id_overlap_dev_test": len(dev_ids & {r["id"] for r in [*test, *cross]}),
        "speaker_metadata": "none in SYRA (speaker_id blank for all rows)",
        "shards_needed": sorted({r["shard"] for r in [*dev, *test, *cross]}),
    }
    (SYRA / "subsets" / "frozen.json").write_text(json.dumps(frozen, indent=2), encoding="utf-8")
    print(json.dumps(frozen))  # noqa: T201 - counts only


def cmd_extract(_: argparse.Namespace) -> None:
    """Copy subset rows (audio bytes + reference text) out of the downloaded shards."""
    import pyarrow.parquet as pq

    for name in ("dev", "test-heldout", "test-crosssource"):
        wanted = {r["id"]: r for r in read_jsonl(SYRA / "subsets" / f"{name}.jsonl")}
        out_dir = SYRA / "subsets" / f"{name}-audio"
        out_dir.mkdir(parents=True, exist_ok=True)
        for shard in sorted({r["shard"] for r in wanted.values()}):
            path = SYRA / "shards" / "data" / f"train-{shard:05d}-of-00026.parquet"
            table = pq.read_table(path, columns=["id", "audio", "transcript_text"])
            for row in table.to_pylist():
                if row["id"] in wanted:
                    (out_dir / f"{row['id']}.wav").write_bytes(row["audio"]["bytes"])
                    (out_dir / f"{row['id']}.txt").write_text(
                        row["transcript_text"], encoding="utf-8"
                    )
    build_concat_60s()


def build_concat_60s(count: int = CLIPS_PER_BUCKET) -> list[dict[str, Any]]:
    """SYRA has almost no clips near 60 s (9 of 24,653 are >= 50 s; none in the dev shards), so
    the 60 s point uses clips built by joining consecutive dev clips (ids in order, same shard)
    up to 55-66 s, references joined the same way. Written next to the dev audio (local only)."""
    import io

    import numpy as np
    import soundfile as sf

    dev = sorted(read_jsonl(SYRA / "subsets" / "dev.jsonl"), key=lambda r: str(r["id"]))
    out: list[dict[str, Any]] = []
    group: list[dict[str, Any]] = []
    for row in dev:
        if group and (
            row["shard"] != group[-1]["shard"]
            or sum(r["duration"] for r in group) + row["duration"] > 66.0
        ):
            group = []
        group.append(row)
        total = sum(r["duration"] for r in group)
        if total >= 55.0:
            name = f"concat60-{len(out):02d}"
            arrays, rates = [], set()
            for part in group:
                data, rate = sf.read(
                    io.BytesIO((audio_dir("dev") / f"{part['id']}.wav").read_bytes()),
                    dtype="float32",
                    always_2d=False,
                )
                arrays.append(data if data.ndim == 1 else data.mean(axis=1))
                rates.add(rate)
            buffer = io.BytesIO()
            sf.write(buffer, np.concatenate(arrays), rates.pop(), format="WAV")
            (audio_dir("dev") / f"{name}.wav").write_bytes(buffer.getvalue())
            text = " ".join(
                (audio_dir("dev") / f"{p['id']}.txt").read_text(encoding="utf-8") for p in group
            )
            (audio_dir("dev") / f"{name}.txt").write_text(text, encoding="utf-8")
            out.append(
                {
                    "id": name,
                    "duration": total,
                    "parts": [p["id"] for p in group],
                    "source": group[0]["source"],
                    "shard": group[0]["shard"],
                }
            )
            group = []
            if len(out) == count:
                break
    write_jsonl(SYRA / "subsets" / "dev-concat60.jsonl", out)
    return out


def bench_clips() -> list[dict[str, Any]]:
    """Bounded dev-bench set: CLIPS_PER_BUCKET dev clips per length bucket (deterministic)."""
    dev = read_jsonl(SYRA / "subsets" / "dev.jsonl")
    clips: list[dict[str, Any]] = []
    for bucket, (low, high) in BUCKETS.items():
        inside = sorted(
            (r for r in dev if low <= r["duration"] <= high), key=lambda r: str(r["id"])
        )
        step = max(1, len(inside) // CLIPS_PER_BUCKET)
        for row in inside[::step][:CLIPS_PER_BUCKET]:
            clips.append({**row, "bucket": bucket})
    concat = SYRA / "subsets" / "dev-concat60.jsonl"
    if not any(c["bucket"] == "60s" for c in clips) and concat.exists():
        clips += [{**row, "bucket": "60s", "constructed": True} for row in read_jsonl(concat)]
    return clips


def nonspeech_clips() -> list[tuple[str, bytes]]:
    """Synthetic non-speech for the hallucination rate: silence, white noise, a 0.5 s click."""
    import io
    import random

    import numpy as np
    import soundfile as sf

    rng = random.Random(20261218)
    clips = []
    for name, seconds, kind in [
        ("silence-5s", 5.0, "silence"),
        ("silence-30s", 30.0, "silence"),
        ("noise-5s", 5.0, "noise"),
        ("noise-15s", 15.0, "noise"),
        ("noise-30s", 30.0, "noise"),
        ("short-0.5s", 0.5, "noise"),
    ]:
        n = int(16000 * seconds)
        if kind == "silence":
            samples = np.zeros(n, dtype="float32")
        else:
            samples = np.array([rng.gauss(0.0, 0.05) for _ in range(n)], dtype="float32")
        buffer = io.BytesIO()
        sf.write(buffer, samples, 16000, format="WAV")
        clips.append((name, buffer.getvalue()))
    return clips


def audio_dir(name: str) -> Path:
    return SYRA / "subsets" / f"{name}-audio"


# --- transcription ---------------------------------------------------------------------------


def add_cuda_dll_dirs() -> None:
    """Windows: make the cuBLAS / cuDNN DLLs from the nvidia-* wheels visible to ctranslate2."""
    if sys.platform != "win32":
        return
    import site

    for root in site.getsitepackages():
        for bin_dir in (Path(root) / "nvidia").glob("*/bin"):
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ['PATH']}"


def load_model(config: Config) -> Any:
    add_cuda_dll_dirs()
    from faster_whisper import WhisperModel

    threads = 12 if config.device == "cpu" else 0
    return WhisperModel(
        str(MODELS / "stt" / MODEL_DIRS[config.model]),
        device=config.device,
        compute_type=config.compute_type,
        cpu_threads=threads,
        num_workers=4,
    )


def transcribe(model: Any, config: Config, data: bytes) -> tuple[str, float]:
    with temp_audio_file(data, suffix=".wav") as path:
        start = time.perf_counter()
        segments, _info = model.transcribe(
            str(path),
            language=config.language,
            task="transcribe",
            beam_size=config.beam_size,
            vad_filter=config.vad_filter,
            condition_on_previous_text=False,
        )
        text = " ".join(segment.text.strip() for segment in segments)
        return text, time.perf_counter() - start


def is_oom(error: BaseException) -> bool:
    message = str(error).lower()
    return "out of memory" in message or "cuda failed" in message or "cublas" in message


def critical_recall(refs: Sequence[str], hyps: Sequence[str]) -> dict[str, float | None]:
    found = total = 0
    for ref, hyp in zip(refs, hyps, strict=True):
        ref_tokens, hyp_text = normalize_text(ref).split(), normalize_text(hyp)
        for term in CRITICAL_TERMS:
            if any(term in token for token in ref_tokens):
                total += 1
                found += term in hyp_text
    return {"terms_in_refs": float(total), "recall": found / total if total else None}


def insertion_rate(refs: Sequence[str], hyps: Sequence[str]) -> float:
    """Share of clips with ≥ 3 consecutive hypothesis words absent from the reference."""
    flagged = 0
    for ref, hyp in zip(refs, hyps, strict=True):
        ref_words = set(normalize_text(ref).split())
        run = 0
        for word in normalize_text(hyp).split():
            run = run + 1 if word not in ref_words else 0
            if run >= 3:
                flagged += 1
                break
    return flagged / len(refs) if refs else 0.0


def score(refs: Sequence[str], hyps: Sequence[str]) -> dict[str, float | None]:
    norm_refs = [normalize_text(r) for r in refs]
    norm_hyps = [normalize_text(h) for h in hyps]
    raw_refs = [" ".join(r.split()) for r in refs]
    raw_hyps = [" ".join(h.split()) for h in hyps]
    critical = critical_recall(refs, hyps)
    return {
        "wer": corpus_wer(norm_refs, norm_hyps),
        "cer": corpus_cer(norm_refs, norm_hyps),
        "wer_raw": corpus_wer(raw_refs, raw_hyps),
        "cer_raw": corpus_cer(raw_refs, raw_hyps),
        "critical_term_recall": critical["recall"],
        "critical_terms_in_refs": critical["terms_in_refs"],
        "insertion_rate": insertion_rate(refs, hyps),
    }


def run_config(config: Config, clips: Sequence[dict[str, Any]], out_dir: Path) -> dict[str, Any]:
    result: dict[str, Any] = {"config": asdict(config), "key": config.key}
    base = baseline_vram_mb() if config.device == "cuda" else 0.0
    hyps: list[dict[str, Any]] = []
    try:
        with VramSampler() as sampler:
            start = time.perf_counter()
            model = load_model(config)
            result["load_s"] = time.perf_counter() - start
            transcribe(model, config, nonspeech_clips()[0][1])  # warm-up, not timed
            for clip in clips:
                data = (audio_dir("dev") / f"{clip['id']}.wav").read_bytes()
                text, seconds = transcribe(model, config, data)
                hyps.append(
                    {
                        "id": clip["id"],
                        "bucket": clip["bucket"],
                        "hyp": text,
                        "latency_s": seconds,
                        "duration": clip["duration"],
                    }
                )
            nonspeech: list[dict[str, Any]] = []
            for name, data in nonspeech_clips():
                text, _ = transcribe(model, config, data)
                nonspeech.append({"id": name, "nonempty": bool(text.strip())})
        result["status"] = "ok"
        result["peak_vram_mb"] = sampler.peak
        result["vram_over_baseline_mb"] = max(0.0, sampler.peak - base)
        del model
    except (RuntimeError, ValueError, MemoryError) as error:
        result["status"] = "oom" if is_oom(error) else "error"
        result["error_kind"] = type(error).__name__
        return result
    result["peak_rss_mb"] = peak_rss_mb()
    refs = [(audio_dir("dev") / f"{h['id']}.txt").read_text(encoding="utf-8") for h in hyps]
    result["dev_bench"] = score(refs, [h["hyp"] for h in hyps])
    result["latency"] = {
        bucket: latency_summary(
            [h["latency_s"] for h in hyps if h["bucket"] == bucket],
            [h["duration"] for h in hyps if h["bucket"] == bucket],
        )
        for bucket in BUCKETS
        if any(h["bucket"] == bucket for h in hyps)
    }
    result["hallucination_nonspeech"] = sum(n["nonempty"] for n in nonspeech) / len(nonspeech)
    write_jsonl(out_dir / "hyp" / f"{config.key.replace('|', '_')}.jsonl", hyps)
    return result


def _isolated(args: list[str]) -> None:
    """Each configuration runs in its own process, so peak RAM/VRAM and OOMs are per config."""
    subprocess.run([sys.executable, "-m", "eval.speech.bench", *args], check=False)  # noqa: S603


def cmd_matrix(args: argparse.Namespace) -> None:
    out_dir = BENCH / args.run_id
    out_dir.mkdir(parents=True, exist_ok=True)
    done = (
        {r["key"] for r in read_jsonl(out_dir / "matrix.jsonl")}
        if (out_dir / "matrix.jsonl").exists()
        else set()
    )
    for config in all_configs():
        if config.key in done or (args.only and args.only not in config.key):
            continue
        _isolated(["one", args.run_id, config.key])


def config_from_key(key: str) -> Config:
    model, dev_ct, beam, vad, lang = key.split("|")
    device, compute = dev_ct.split("-", 1)
    return Config(
        model, device, compute, int(beam[1:]), vad == "vad", None if lang == "auto" else lang
    )


def cmd_one(args: argparse.Namespace) -> None:
    out_dir = BENCH / args.run_id
    config = config_from_key(args.key)
    clips = bench_clips()
    result = run_config(config, clips, out_dir)
    with (out_dir / "matrix.jsonl").open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(result) + "\n")
    print(config.key, result["status"])  # noqa: T201 - config name and status only


def cmd_concur(args: argparse.Namespace) -> None:
    config = config_from_key(args.key)
    model = load_model(config)
    clips = [c for c in bench_clips() if c["bucket"] == "30s"]
    payloads = [(audio_dir("dev") / f"{c['id']}.wav").read_bytes() for c in clips]
    transcribe(model, config, payloads[0])
    results = {}
    for workers in (1, 2, 4):
        jobs = (payloads * 4)[: max(4, workers * 2)]
        start = time.perf_counter()
        with ThreadPoolExecutor(max_workers=workers) as pool:
            latencies = [s for _, s in pool.map(lambda d: transcribe(model, config, d), jobs)]
        wall = time.perf_counter() - start
        results[str(workers)] = {
            "requests": len(jobs),
            "wall_s": wall,
            **latency_summary(latencies, [30.0] * len(latencies)),
        }
    out = BENCH / args.run_id / "concurrency.json"
    out.write_text(json.dumps({"key": config.key, "results": results}, indent=2), "utf-8")


def iter_rows(name: str) -> Iterator[dict[str, Any]]:
    yield from read_jsonl(SYRA / "subsets" / f"{name}.jsonl")


def cmd_heldout(args: argparse.Namespace) -> None:
    """One run only, after selection on dev: the held-out podcast subset and the cross-source
    (Lahgtna) subset, both never used for any choice."""
    out = BENCH / args.run_id / "heldout.json"
    if out.exists():
        raise SystemExit("held-out evaluation already run for this run id (one run only)")
    config = config_from_key(args.key)
    model = load_model(config)
    result: dict[str, Any] = {"key": config.key}
    for name in ("test-heldout", "test-crosssource"):
        refs, hyps, latencies, durations = [], [], [], []
        for row in iter_rows(name):
            data = (audio_dir(name) / f"{row['id']}.wav").read_bytes()
            text, seconds = transcribe(model, config, data)
            refs.append((audio_dir(name) / f"{row['id']}.txt").read_text("utf-8"))
            hyps.append(text)
            latencies.append(seconds)
            durations.append(row["duration"])
        result[name] = {
            "n": len(refs),
            "hours": sum(durations) / 3600,
            **score(refs, hyps),
            "latency_all": latency_summary(latencies, durations),
        }
    out.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result))  # noqa: T201 - numbers only


P95_60S_BUDGET_S = 18.0  # S8.md §3.6 STT allocation for a 60 s clip (diagnostic here)


def select_config(rows: Sequence[dict[str, Any]]) -> dict[str, Any] | None:
    """Lowest normalized dev-bench WER among configs whose 60 s P95 fits the 18 s allocation.
    Ties within 0.5 WER points prefer forced Arabic (A-3 default; no language misdetection on
    short or noisy clips), then the lower 60 s P95. (Tie-break revised 2026-12-20 after the
    first report: the 'ar' and 'auto' leaders had identical WER and a P95 gap within run-to-run
    noise.)"""
    fits = [r for r in rows if r["status"] == "ok" and r["p95_60s"] <= P95_60S_BUDGET_S]
    if not fits:
        return None
    best_wer = min(r["wer"] for r in fits)
    close = [r for r in fits if r["wer"] <= best_wer + 0.005]
    return min(close, key=lambda r: (not str(r["key"]).endswith("|ar"), r["p95_60s"]))


def cmd_report(args: argparse.Namespace) -> None:
    out_dir = BENCH / args.run_id
    latest: dict[str, dict[str, Any]] = {}
    for line in read_jsonl(out_dir / "matrix.jsonl"):
        latest[line["key"]] = line  # a re-run of a config replaces the earlier line
    rows = []
    for key, result in sorted(latest.items()):
        row: dict[str, Any] = {"key": key, "status": result["status"]}
        if result["status"] == "ok":
            hyps = read_jsonl(out_dir / "hyp" / f"{key.replace('|', '_')}.jsonl")
            refs = [(audio_dir("dev") / f"{h['id']}.txt").read_text("utf-8") for h in hyps]
            row.update(score(refs, [h["hyp"] for h in hyps]))
            row.update(
                {
                    "load_s": result["load_s"],
                    "peak_vram_mb": result.get("peak_vram_mb"),
                    "vram_over_baseline_mb": result.get("vram_over_baseline_mb"),
                    "peak_rss_mb": result.get("peak_rss_mb"),
                    "hallucination_nonspeech": result["hallucination_nonspeech"],
                    "latency": result["latency"],
                    "p95_60s": result["latency"].get("60s", {}).get("p95_s", float("inf")),
                }
            )
        else:
            row["error_kind"] = result.get("error_kind")
        rows.append(row)
    selected = select_config(rows)
    summary = {
        "run_id": args.run_id,
        "configs": len(rows),
        "ok": sum(r["status"] == "ok" for r in rows),
        "oom": [r["key"] for r in rows if r["status"] == "oom"],
        "error": [r["key"] for r in rows if r["status"] == "error"],
        "selection_rule": "min dev WER, 60 s P95 <= 18 s; ties (0.5 pt) -> forced ar, then P95",
        "selected": selected["key"] if selected else None,
        "rows": rows,
    }
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({k: summary[k] for k in ("configs", "ok", "oom", "error", "selected")}))  # noqa: T201


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("subsets")
    p.add_argument("--dev-hours", type=float, default=2.0)
    p.add_argument("--test-hours", type=float, default=2.0)
    p.add_argument("--seed", type=int, default=20261218)
    p.add_argument("--main-source", default="01_SYRIAN_PODCAST")
    p.add_argument("--dev-shards", type=int, nargs="+", default=[2, 3])
    p.add_argument("--test-shards", type=int, nargs="+", default=[21, 22])
    sub.add_parser("extract")
    p = sub.add_parser("matrix")
    p.add_argument("run_id")
    p.add_argument("--only", default="")
    p = sub.add_parser("one")
    p.add_argument("run_id")
    p.add_argument("key")
    p = sub.add_parser("concur")
    p.add_argument("run_id")
    p.add_argument("key")
    p = sub.add_parser("report")
    p.add_argument("run_id")
    p = sub.add_parser("heldout")
    p.add_argument("run_id")
    p.add_argument("key")
    args = parser.parse_args()
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    handlers = {
        "subsets": cmd_subsets,
        "extract": cmd_extract,
        "matrix": cmd_matrix,
        "one": cmd_one,
        "concur": cmd_concur,
        "heldout": cmd_heldout,
        "report": cmd_report,
    }
    handlers[args.command](args)


if __name__ == "__main__":
    main()
