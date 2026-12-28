// Photo and video picking (expo-image-picker). EXIF is never returned to JS (D-23; the server still
// strips it). The system photo picker needs no runtime permission on Android 13+ and iOS 14+, and the
// files app needs none on any version. One call opens one picker: cancelling or a failure never opens
// another one.
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type MediaKind = 'image' | 'video';

export interface PickedMedia {
  uri: string;
  name: string;
  /** Null when the platform did not report one; callers infer it from the name. */
  mimeType: string | null;
  size: number;
  durationMs: number | null;
}

export type PickMediaResult =
  /** `unreadable`: files that were chosen but are empty or could not be read. */
  | { status: 'picked'; files: PickedMedia[]; unreadable: number }
  | { status: 'canceled' }
  | { status: 'failed' };

/**
 * Android 8–10 never have the system photo picker (it needs API 30 or later). There expo-image-picker
 * falls back to a Google Play services module that some phones cannot download, and it then shows the
 * same error on every try (Huawei INE-LX1, API 28). `legacy` opens the phone's own files app instead
 * (`ACTION_GET_CONTENT`). Newer Android and iOS keep the photo picker.
 */
const FIRST_API_WITH_PHOTO_PICKER = 30;
const needsFilesApp = () =>
  Platform.OS === 'android' && Number(Platform.Version) < FIRST_API_WITH_PHOTO_PICKER;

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
  if (asset.fileSize) return asset.fileSize;
  try {
    return new File(asset.uri).size;
  } catch {
    return 0;
  }
}

/** Opens the library for photos or videos. */
export async function pickMedia(kind: MediaKind, limit: number): Promise<PickMediaResult> {
  const legacy = needsFilesApp();
  let result: ImagePicker.ImagePickerResult | undefined;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: [kind === 'image' ? 'images' : 'videos'],
      exif: false,
      allowsMultipleSelection: true,
      // The files app cannot limit the choice: files over the limit would be dropped in silence. One
      // more than there is room for lets the caller see, and say, that there were too many.
      selectionLimit: legacy ? limit + 1 : limit,
      // iOS: JPEG / H.264 instead of HEIC / HEVC where possible.
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      quality: 1,
      ...(legacy ? { legacy: true } : {}),
    });
  } catch {
    return { status: 'failed' };
  }
  if (result?.canceled) return { status: 'canceled' };
  const assets = (result?.assets ?? []).filter((asset) => Boolean(asset?.uri));
  if (assets.length === 0) return { status: 'failed' };
  const files = assets.map((asset, i) => {
    const name = asset.fileName ?? asset.uri.split('/').pop() ?? `${kind}-${i + 1}`;
    return {
      uri: asset.uri,
      name,
      mimeType: asset.mimeType ?? mimeFromName(name),
      size: sizeOf(asset),
      durationMs: asset.duration ?? null,
    };
  });
  const readable = files.filter((file) => file.size > 0);
  return { status: 'picked', files: readable, unreadable: files.length - readable.length };
}
