// Photo and video picking (expo-image-picker). EXIF is never returned to JS (D-23; the server still
// strips it). The system photo picker needs no runtime permission on Android 13+ and iOS 14+.
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export type MediaKind = 'image' | 'video';

export interface PickedMedia {
  uri: string;
  name: string;
  /** Null when the platform did not report one; callers infer it from the name. */
  mimeType: string | null;
  size: number;
  durationMs: number | null;
}

const EXTENSION_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

/** MIME type from a file name, for platforms that leave `mimeType` empty. */
export function mimeFromName(name: string): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME[ext] ?? null;
}

function sizeOf(asset: ImagePicker.ImagePickerAsset): number {
  if (typeof asset.fileSize === 'number') return asset.fileSize;
  try {
    return new File(asset.uri).size;
  } catch {
    return 0;
  }
}

/** Opens the library for photos or videos; resolves [] when the user cancels. */
export async function pickMedia(kind: MediaKind, limit: number): Promise<PickedMedia[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: [kind === 'image' ? 'images' : 'videos'],
    exif: false,
    allowsMultipleSelection: true,
    selectionLimit: limit,
    // iOS: JPEG / H.264 instead of HEIC / HEVC where possible.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 1,
  });
  if (result.canceled) return [];
  return result.assets.map((asset, i) => {
    const name = asset.fileName ?? asset.uri.split('/').pop() ?? `${kind}-${i + 1}`;
    return {
      uri: asset.uri,
      name,
      mimeType: asset.mimeType ?? mimeFromName(name),
      size: sizeOf(asset),
      durationMs: asset.duration ?? null,
    };
  });
}
