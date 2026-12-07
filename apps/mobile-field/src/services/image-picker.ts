// Photo picking for the field action report (S7 P4, owner Q11): one image from the device library via
// expo-image-picker (approved in the plan, same version as the citizen app). Library only (no camera,
// `cameraPermission: false` in app.json), EXIF is never returned to JS (D-23; the server still strips
// it), no editing or compression. The system photo picker needs no runtime permission on Android 13+
// and iOS 14+; when the picker cannot open (e.g. photo access refused) the caller gets `failed`.
// A picked photo is only a local file: it is uploaded with the report, never before.
import * as ImagePicker from 'expo-image-picker';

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
  let result: ImagePicker.ImagePickerResult;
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
    });
  } catch {
    return { status: 'failed' };
  }
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return { status: 'canceled' };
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
