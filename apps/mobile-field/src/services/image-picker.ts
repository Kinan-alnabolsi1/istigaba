// Photo picking for the field action report (S7 P4, owner Q11): one image from the device library via
// expo-image-picker (approved in the plan, same version as the citizen app). Library only (no camera,
// `cameraPermission: false` in app.json), EXIF is never returned to JS (D-23; the server still strips
// it), no editing or compression. The system photo picker needs no runtime permission on Android 13+
// and iOS 14+; when the picker cannot open (e.g. photo access refused) the caller gets `failed`.
// Android 8–10 open the phone's files app instead (`needsFilesApp`), which needs no permission either.
// A picked photo is only a local file: it is uploaded with the report, never before.
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export interface PickedImage {
  uri: string;
  name: string;
  /** Null when neither the platform nor the file name tells the type. */
  mimeType: string | null;
  /** Bytes, or null when the platform did not report a size (no file-system read in this app). */
  size: number | null;
}

export type PickImageResult =
  { status: 'picked'; image: PickedImage } | { status: 'canceled' } | { status: 'failed' };

/**
 * Android 8–10 never have the system photo picker (it needs API 30 or later). There expo-image-picker
 * falls back to a Google Play services module that some phones cannot download (Huawei INE-LX1, API
 * 28). `legacy` opens the phone's own files app instead. Same rule as the citizen app.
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
  heif: 'image/heif',
  gif: 'image/gif',
};

/** MIME type from a file name, for platforms that leave `mimeType` empty. */
export function mimeFromName(name: string): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME[ext] ?? null;
}

export async function pickImage(): Promise<PickImageResult> {
  let result: ImagePicker.ImagePickerResult | undefined;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      exif: false,
      allowsMultipleSelection: false,
      allowsEditing: false,
      // iOS: JPEG instead of HEIC where possible.
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      quality: 1,
      ...(needsFilesApp() ? { legacy: true } : {}),
    });
  } catch {
    return { status: 'failed' };
  }
  if (result?.canceled) return { status: 'canceled' };
  const asset = result?.assets?.[0];
  // Not cancelled, but nothing usable came back.
  if (!asset?.uri) return { status: 'failed' };
  const name = asset.fileName ?? asset.uri.split('/').pop() ?? 'photo';
  return {
    status: 'picked',
    image: {
      uri: asset.uri,
      name,
      mimeType: asset.mimeType ?? mimeFromName(name),
      size: typeof asset.fileSize === 'number' ? asset.fileSize : null,
    },
  };
}
