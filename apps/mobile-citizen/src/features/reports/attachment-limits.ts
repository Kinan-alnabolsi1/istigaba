// D-24 attachment limits (root CLAUDE.md). Checked on the client before upload; the server is
// authoritative. If Track A exports these from @istigaba/config, switch to them (S3 gap G3).
import type { Message } from '@istigaba/mobile-auth';

const MB = 1024 * 1024;

export type AttachmentKind = 'image' | 'video' | 'audio';

export const ATTACHMENT_LIMITS = {
  maxCount: 5,
  image: { mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * MB },
  video: { mimeTypes: ['video/mp4'], maxBytes: 50 * MB },
  audio: { mimeTypes: ['audio/mp4', 'audio/mpeg', 'audio/wav'], maxBytes: 5 * MB, maxSeconds: 60 },
} as const;

/** A file picked or recorded on the device, waiting to be sent with the report. */
export interface LocalAttachment {
  id: string;
  kind: AttachmentKind;
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  durationMs?: number;
}

const TYPE_KEY: Record<AttachmentKind, string> = {
  image: 'mobile:reports.limits.imageType',
  video: 'mobile:reports.limits.videoType',
  audio: 'mobile:reports.limits.audioType',
};
const SIZE_KEY: Record<AttachmentKind, string> = {
  image: 'mobile:reports.limits.imageSize',
  video: 'mobile:reports.limits.videoSize',
  audio: 'mobile:reports.limits.audioSize',
};

/** The localized reason a file is refused, or null when it is within the limits. */
export function checkAttachment(file: LocalAttachment): Message | null {
  const limit = ATTACHMENT_LIMITS[file.kind];
  if (!(limit.mimeTypes as readonly string[]).includes(file.mimeType)) {
    return { key: TYPE_KEY[file.kind] };
  }
  if (file.size > limit.maxBytes) {
    return { key: SIZE_KEY[file.kind], params: { max: limit.maxBytes / MB } };
  }
  // Whole seconds: the recorder stops itself at the cap and may overshoot it by a few milliseconds.
  if (
    file.kind === 'audio' &&
    file.durationMs !== undefined &&
    Math.round(file.durationMs / 1000) > ATTACHMENT_LIMITS.audio.maxSeconds
  ) {
    return {
      key: 'mobile:reports.limits.audioDuration',
      params: { max: ATTACHMENT_LIMITS.audio.maxSeconds },
    };
  }
  return null;
}

export const tooManyMessage = (): Message => ({
  key: 'mobile:reports.limits.tooMany',
  params: { max: ATTACHMENT_LIMITS.maxCount },
});
