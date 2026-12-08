// S8 P0 (plan §6.4): deleting a local recording reports whether the file is really gone, so the AI
// voice flow never claims a deletion it does not have. expo-file-system is mocked (test/setup.ts).
import { File } from 'expo-file-system';
import { deleteRecording, deleteRecordingChecked } from '../src/services/audio';

type MockFile = typeof File & { existing: Set<string>; deleted: string[] };
const files = File as MockFile;
const URI = 'file:///cache/Audio/recording-ai-1.m4a';

beforeEach(() => {
  jest.restoreAllMocks();
  files.existing.clear();
  files.deleted.length = 0;
});

describe('FR-018 NFR-015 deleteRecordingChecked', () => {
  it('FR-018 H2 deletes an existing recording and returns true once the file no longer exists', () => {
    files.existing.add(URI);

    expect(deleteRecordingChecked(URI)).toBe(true);

    expect(files.existing.has(URI)).toBe(false);
    expect(files.deleted).toEqual([URI]);
  });

  it('FR-018 H2 a recording that is already gone counts as deleted, without a second delete', () => {
    expect(deleteRecordingChecked(URI)).toBe(true);
    expect(files.deleted).toEqual([]);
  });

  it('FR-018 H2 returns false when the delete throws and the file is still there', () => {
    files.existing.add(URI);
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

    expect(deleteRecordingChecked(URI)).toBe(false);
    expect(files.existing.has(URI)).toBe(true);
  });

  it('FR-018 H2 returns false when the delete returns but the file still exists (never assumed)', () => {
    files.existing.add(URI);
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {});

    expect(deleteRecordingChecked(URI)).toBe(false);
  });

  it('FR-018 H2 returns true when the delete throws but the file is in fact gone', () => {
    files.existing.add(URI);
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      files.existing.delete(URI);
      throw new Error('already removed by the OS');
    });

    expect(deleteRecordingChecked(URI)).toBe(true);
  });

  it('FR-018 H2 returns false when the file system cannot tell whether the file exists', () => {
    files.existing.add(URI);
    jest.spyOn(File.prototype, 'exists', 'get').mockImplementation(() => {
      throw new Error('invalid uri');
    });

    expect(deleteRecordingChecked(URI)).toBe(false);
  });

  it('FR-018 H2 returns false for an empty uri instead of claiming a deletion', () => {
    expect(deleteRecordingChecked('')).toBe(false);
  });
});

describe('FR-007 deleteRecording (S3 callers unchanged)', () => {
  it('FR-007 still returns nothing and never throws, even when the delete fails', () => {
    files.existing.add(URI);
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

    expect(deleteRecording(URI)).toBeUndefined();
  });

  it('FR-007 H2 still deletes an existing recording', () => {
    files.existing.add(URI);
    deleteRecording(URI);
    expect(files.existing.has(URI)).toBe(false);
  });
});
