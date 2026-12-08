// D-24 limits (root CLAUDE.md), checked on the client; the server stays authoritative.
import {
  ATTACHMENT_LIMITS,
  checkAttachment,
  VOICE_NOTE_AUTO_STOP_MS,
  type LocalAttachment,
} from '../src/features/reports/attachment-limits';

const MB = 1024 * 1024;
const file = (extra: Partial<LocalAttachment>): LocalAttachment => ({
  id: 'a1',
  kind: 'image',
  uri: 'file:///cache/a.jpg',
  name: 'a.jpg',
  mimeType: 'image/jpeg',
  size: MB,
  ...extra,
});

describe('FR-007 attachment limits (D-24)', () => {
  it('FR-007 the limits match D-24', () => {
    expect(ATTACHMENT_LIMITS).toEqual({
      maxCount: 5,
      image: { mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * MB },
      video: { mimeTypes: ['video/mp4'], maxBytes: 50 * MB },
      audio: {
        mimeTypes: ['audio/mp4', 'audio/mpeg', 'audio/wav'],
        maxBytes: 5 * MB,
        maxSeconds: 60,
        maxDurationMs: 60_000,
      },
    });
  });

  it('FR-007 accepts JPEG, PNG and WebP photos up to 10 MB', () => {
    expect(checkAttachment(file({ size: 10 * MB }))).toBeNull();
    expect(checkAttachment(file({ mimeType: 'image/png' }))).toBeNull();
    expect(checkAttachment(file({ mimeType: 'image/webp' }))).toBeNull();
  });

  it('FR-007 refuses an oversize photo and another image format', () => {
    expect(checkAttachment(file({ size: 10 * MB + 1 }))).toEqual({
      key: 'mobile:reports.limits.imageSize',
      params: { max: 10 },
    });
    expect(checkAttachment(file({ mimeType: 'image/heic' }))).toEqual({
      key: 'mobile:reports.limits.imageType',
    });
  });

  it('FR-007 accepts MP4 video up to 50 MB and refuses other formats or sizes', () => {
    const video = (extra: Partial<LocalAttachment>) =>
      file({ kind: 'video', mimeType: 'video/mp4', name: 'v.mp4', ...extra });
    expect(checkAttachment(video({ size: 50 * MB }))).toBeNull();
    expect(checkAttachment(video({ size: 50 * MB + 1 }))).toEqual({
      key: 'mobile:reports.limits.videoSize',
      params: { max: 50 },
    });
    expect(checkAttachment(video({ mimeType: 'video/quicktime' }))).toEqual({
      key: 'mobile:reports.limits.videoType',
    });
  });

  it('FR-007 voice notes are limited to 5 MB and 60 seconds', () => {
    const audio = (extra: Partial<LocalAttachment>) =>
      file({ kind: 'audio', mimeType: 'audio/mp4', name: 'n.m4a', durationMs: 30_000, ...extra });
    expect(checkAttachment(audio({}))).toBeNull();
    expect(checkAttachment(audio({ durationMs: 61_000 }))).toEqual({
      key: 'mobile:reports.limits.audioDuration',
      params: { max: 60 },
    });
    expect(checkAttachment(audio({ size: 5 * MB + 1 }))).toEqual({
      key: 'mobile:reports.limits.audioSize',
      params: { max: 5 },
    });
  });

  it('FR-007 voice note length is checked strictly in milliseconds, without rounding (S3 A02)', () => {
    const audio = (durationMs: number) =>
      file({ kind: 'audio', mimeType: 'audio/mp4', name: 'n.m4a', durationMs });
    const refused = { key: 'mobile:reports.limits.audioDuration', params: { max: 60 } };
    expect(checkAttachment(audio(59_999))).toBeNull();
    expect(checkAttachment(audio(60_000))).toBeNull();
    expect(checkAttachment(audio(60_000.4))).toEqual(refused);
    expect(checkAttachment(audio(60_001))).toEqual(refused);
    expect(checkAttachment(audio(60_400))).toEqual(refused);
  });

  it('FR-007 the recorder stops itself 1 s before the 60 s cap', () => {
    expect(VOICE_NOTE_AUTO_STOP_MS).toBe(59_000);
    expect(VOICE_NOTE_AUTO_STOP_MS).toBeLessThan(ATTACHMENT_LIMITS.audio.maxDurationMs);
  });
});
