// Client check of the field action photo (owner Q11, until Track A answers S7-G7): images only,
// jpeg/png/webp, at most 10 MB (D-24's image rule for report attachments). The server stays the
// authority (422); a photo whose size the platform did not report is not refused here.
import type { Message } from '@istigaba/mobile-auth';
import type { PickedImage } from '../../services/image-picker';

export const ACTION_ATTACHMENT_LIMITS = {
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
  maxMb: 10,
} as const;

const MB = 1024 * 1024;

/** Null when the photo may be attached, otherwise the localized reason. */
export function checkActionImage(image: PickedImage): Message | null {
  if (!image.mimeType || !ACTION_ATTACHMENT_LIMITS.mimeTypes.includes(image.mimeType)) {
    return { key: 'mobile:missions.action.imageType' };
  }
  if (image.size !== null && image.size > ACTION_ATTACHMENT_LIMITS.maxMb * MB) {
    return {
      key: 'mobile:missions.action.imageSize',
      params: { max: ACTION_ATTACHMENT_LIMITS.maxMb },
    };
  }
  return null;
}

/** "1.8": megabytes with one decimal, Latin digits (design 06). */
export function formatMb(bytes: number): string {
  return (bytes / MB).toFixed(1);
}
