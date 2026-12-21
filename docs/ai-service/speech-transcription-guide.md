# S8 speech reference and scoring guide

The approved C-1 route uses the existing SYRA references for local academic evaluation. No human recording or new transcription exercise is authorized. The [Whisper report](whisper-benchmark-s8b.md) credits SYRA — Syrian Arabic Speech Dataset for ASR & TTS, Overtech, revision `caefe540a784…`. Its research license excludes re-hosting and redistribution. Keep recordings, references, hypotheses and IDs local and outside Git, Drive and demos.

## Fixed procedure

- Compare the recognized Arabic text to the supplied reference. Keep dialect vocabulary and spelling. Do not manually correct the reference or hypothesis after recognition. The selected decoder uses large-v3, CUDA float16, Arabic, beam 5, VAD and no conditioning on previous text.
- Apply [M-WER normalization](../../apps/ai-service/eval/speech/normalize.py) symmetrically for normalized WER and CER. Remove annotation tags, diacritics and tatweel. Map alef variants and Arabic digit forms. Replace punctuation and symbols with spaces and collapse whitespace. Preserve ة versus ه and ى versus ي. Do not apply this scoring transform to citizen descriptions.
- Use [corpus edit distance](../../apps/ai-service/eval/speech/wer.py) summed over clips and divided by the total reference word or character count. Keep raw and normalized scores distinct. An empty hypothesis for speech counts as deletions. Report non-speech output separately. No example-level logs.
- Deployment uses a temporary file only. Laravel strips identifying filenames, sends an audio part with the internal key and request ID, and removes the upload on transcription exit. The AI route removes its temporary copy on success or failure. Review uses the cleaned transcript. Only the citizen can correct and confirm the description.

## Interpretation

The [local paired check](s8-local-results.md) compares the same extractor on reference and recognized text. Agreement includes shared abstentions. Neither the reference nor the recognized text provides a gold incident label. Speaker overlap across the podcast shards is unknown. The separate Lahgtna subset is source-disjoint. Preserve the [completed results](whisper-benchmark-s8b.md) without reopening the held-out sets or repeating selection. Any formal incident-voice claim requires independent eligible data and the applicable owner decision under [S8](../plans/S8.md).
