// S8 P3 (plan §5.2, §6): the voice draft pipeline in ai-draft/voice-draft.ts. The finalized file is
// checked again right before the request (exists, size read from the file system, duration ≤ 60,000 ms,
// size ≤ 5 MB = 5 × 1024 × 1024 bytes); a refused file is deleted before any request (D5); a sent file is
// deleted only after the request settled (D6), with the outcome of `deleteRecordingChecked` returned.
// expo-file-system is mocked (test/setup.ts); the API module is spied on.
import { File } from 'expo-file-system';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import {
  checkVoiceDraftFile,
  submitVoiceDraft,
  VOICE_DRAFT_LIMITS,
} from '../src/features/ai-draft/voice-draft';
import * as audio from '../src/services/audio';
import { apiError, draft } from './fixtures';

// voice-draft reads the D-24 limits through the reports feature's public index, which also exports
// its screens; their router is not used here.
jest.mock('expo-router', () => ({ useRouter: jest.fn(), useLocalSearchParams: () => ({}) }));

type MockFile = typeof File & {
  existing: Set<string>;
  sizes: Map<string, number>;
  deleted: string[];
};
const files = File as MockFile;
const URI = 'file:///cache/Audio/recording-ai-1.m4a';
const MB = 1024 * 1024;

function recorded({ size = 300_000, durationMs = 14_000 } = {}) {
  files.existing.add(URI);
  files.sizes.set(URI, size);
  return { uri: URI, size, durationMs };
}

beforeEach(() => {
  jest.restoreAllMocks();
  files.existing.clear();
  files.sizes.clear();
  files.deleted.length = 0;
  // Forget recordings an earlier test left undeletable: their mock files are gone now.
  audio.retryUndeletedRecordings();
});

describe('FR-014 voice draft limits (S8 plan §6.1)', () => {
  it('FR-014 the limits are 59,000 ms auto-stop, 60,000 ms duration, 5 MiB (5,242,880 bytes) and m4a', () => {
    expect(VOICE_DRAFT_LIMITS).toEqual({
      autoStopMs: 59_000,
      maxDurationMs: 60_000,
      maxBytes: 5 * MB,
      mimeType: 'audio/mp4',
    });
  });

  it('FR-014 accepts 60,000 ms exactly and refuses 60,001 ms (strict, never rounded)', () => {
    expect(checkVoiceDraftFile(recorded({ durationMs: 60_000 }))).toBeNull();
    expect(checkVoiceDraftFile(recorded({ durationMs: 60_001 }))).toBe('tooLong');
    expect(checkVoiceDraftFile(recorded({ durationMs: 60_000.4 }))).toBe('tooLong');
  });

  it('FR-014 accepts a file under 5 MB and exactly 5 MB, refuses one byte more', () => {
    expect(checkVoiceDraftFile(recorded({ size: 1 * MB }))).toBeNull();
    expect(checkVoiceDraftFile(recorded({ size: 5 * MB }))).toBeNull();
    expect(checkVoiceDraftFile(recorded({ size: 5 * MB + 1 }))).toBe('tooLarge');
  });

  it('FR-014 the size is read from the file system now, not taken from the recording', () => {
    const recording = recorded({ size: 300_000 });
    files.sizes.set(URI, 6 * MB); // the file on disk is what would be uploaded

    expect(checkVoiceDraftFile(recording)).toBe('tooLarge');
  });

  it('FR-014 a missing, empty or unreadable file and an unknown duration are refused', () => {
    expect(checkVoiceDraftFile({ uri: URI, size: 10, durationMs: 1_000 })).toBe('missing');
    expect(checkVoiceDraftFile({ uri: '', size: 10, durationMs: 1_000 })).toBe('missing');
    expect(checkVoiceDraftFile(recorded({ size: 0 }))).toBe('empty');
    expect(checkVoiceDraftFile(recorded({ durationMs: Number.NaN }))).toBe('unreadable');
    expect(checkVoiceDraftFile(recorded({ durationMs: 0 }))).toBe('unreadable');

    const recording = recorded();
    jest.spyOn(File.prototype, 'size', 'get').mockImplementation(() => {
      throw new Error('EIO');
    });
    expect(checkVoiceDraftFile(recording)).toBe('unreadable');
  });
});

describe('FR-014 FR-018 submitVoiceDraft: D5 and D6 (S8 plan §6.3)', () => {
  it('FR-014 NFR-014 sends only the file uri with the abort signal and returns the draft', async () => {
    const voiceDraft = draft({ input_mode: 'voice', input_text: 'نص مفرغ' });
    const create = jest.spyOn(aiDraftsApi, 'createFromAudio').mockResolvedValue(voiceDraft);
    const controller = new AbortController();
    const onProgress = jest.fn();

    const result = await submitVoiceDraft(recorded(), { signal: controller.signal, onProgress });

    expect(create).toHaveBeenCalledWith({ uri: URI }, { signal: controller.signal, onProgress });
    expect(result).toEqual({ kind: 'created', draft: voiceDraft, deleted: true });
  });

  it('FR-018 H2 D6 the file still exists while the request is pending and is deleted once it settled', async () => {
    let resolve!: (value: ReturnType<typeof draft>) => void;
    jest
      .spyOn(aiDraftsApi, 'createFromAudio')
      .mockReturnValue(new Promise((res) => (resolve = res)));

    const result = submitVoiceDraft(recorded(), {});
    await Promise.resolve();
    // Still pending: the client may re-read the file for its one replay after a 401 refresh.
    expect(files.existing.has(URI)).toBe(true);
    expect(files.deleted).toEqual([]);

    resolve(draft());
    await expect(result).resolves.toMatchObject({ kind: 'created', deleted: true });
    expect(files.existing.has(URI)).toBe(false);
    expect(files.deleted).toEqual([URI]);
  });

  it.each([
    ['422', apiError(422, 'validation_failed')],
    ['429', apiError(429, 'rate_limited')],
    ['500', apiError(500, 'internal_error')],
    ['503 ai_component_unavailable', apiError(503, 'ai_component_unavailable')],
    ['network or timeout', apiError(0, 'network_error')],
  ])('FR-018 H2 D6 the file is deleted after a %s failure', async (_label, error) => {
    jest.spyOn(aiDraftsApi, 'createFromAudio').mockRejectedValue(error);

    const result = await submitVoiceDraft(recorded(), {});

    expect(result).toEqual({ kind: 'failed', error, deleted: true });
    expect(files.existing.has(URI)).toBe(false);
  });

  it('FR-018 H2 D6 the file is deleted after an aborted request settled', async () => {
    const controller = new AbortController();
    jest
      .spyOn(aiDraftsApi, 'createFromAudio')
      .mockImplementation(
        (_recording, options) =>
          new Promise((_res, rej) =>
            options?.signal?.addEventListener('abort', () => rej(apiError(0, 'network_error'))),
          ),
      );

    const result = submitVoiceDraft(recorded(), { signal: controller.signal });
    expect(files.existing.has(URI)).toBe(true);
    controller.abort();

    await expect(result).resolves.toMatchObject({ kind: 'failed', deleted: true });
    expect(files.existing.has(URI)).toBe(false);
  });

  it.each([
    ['too long', { durationMs: 60_001 }, 'tooLong'],
    ['too large', { size: 5 * MB + 1 }, 'tooLarge'],
    ['empty', { size: 0 }, 'empty'],
  ] as const)(
    'FR-014 FR-018 H2 D5 a %s file is deleted before any request and never sent',
    async (_label, options, reason) => {
      const create = jest.spyOn(aiDraftsApi, 'createFromAudio');
      const remove = jest.spyOn(audio, 'deleteRecordingChecked');

      const result = await submitVoiceDraft(recorded(options), {});

      expect(result).toEqual({ kind: 'refused', reason, deleted: true });
      expect(create).not.toHaveBeenCalled();
      expect(remove).toHaveBeenCalledWith(URI);
      expect(files.existing.has(URI)).toBe(false);
    },
  );

  it('FR-018 H2 a failed delete is reported as not deleted and the file stays traceable', async () => {
    jest.spyOn(aiDraftsApi, 'createFromAudio').mockResolvedValue(draft());
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

    const result = await submitVoiceDraft(recorded(), {});

    expect(result).toMatchObject({ kind: 'created', deleted: false });
    expect(files.existing.has(URI)).toBe(true);
    expect(audio.getUndeletedRecordings()).toEqual([URI]);
  });
});

describe('FR-018 undeleted recordings stay traceable (S8 plan §6.4)', () => {
  it('FR-018 H2 a recording whose delete failed is listed until a later delete confirms it gone', () => {
    files.existing.add(URI);
    const failing = jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

    expect(audio.deleteRecordingChecked(URI)).toBe(false);
    expect(audio.getUndeletedRecordings()).toEqual([URI]);

    failing.mockRestore();
    expect(audio.retryUndeletedRecordings()).toEqual([]);
    expect(files.existing.has(URI)).toBe(false);
    expect(audio.getUndeletedRecordings()).toEqual([]);
  });

  it('FR-018 H2 a repeated delete request of the same file is harmless and counts as deleted', () => {
    files.existing.add(URI);

    expect(audio.deleteRecordingChecked(URI)).toBe(true);
    expect(audio.deleteRecordingChecked(URI)).toBe(true);
    expect(files.deleted).toEqual([URI]);
  });
});
