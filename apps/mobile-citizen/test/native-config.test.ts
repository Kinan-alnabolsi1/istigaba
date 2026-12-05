// S3 native modules: the app config asks only for what the citizen flows need, and the Jest mocks load.
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Audio from 'expo-audio';
import { File } from 'expo-file-system';

import appJson from '../app.json';

type PluginEntry = string | [string, Record<string, unknown>];

function pluginOptions(name: string): Record<string, unknown> | undefined {
  const entry = (appJson.expo.plugins as PluginEntry[]).find((p) =>
    typeof p === 'string' ? p === name : p[0] === name,
  );
  if (entry === undefined) return undefined;
  return typeof entry === 'string' ? {} : entry[1];
}

describe('S3 native modules', () => {
  it('FR-007 app config registers the image picker, location and audio plugins', () => {
    expect(pluginOptions('expo-image-picker')).toBeDefined();
    expect(pluginOptions('expo-location')).toBeDefined();
    expect(pluginOptions('expo-audio')).toBeDefined();
  });

  it('FR-007 D-32 location is foreground only: no background location or foreground service', () => {
    const location = pluginOptions('expo-location') ?? {};
    expect(location.isAndroidBackgroundLocationEnabled).not.toBe(true);
    expect(location.isIosBackgroundLocationEnabled).not.toBe(true);
    expect(location.isAndroidForegroundServiceEnabled).not.toBe(true);
    expect(location.locationAlwaysPermission).toBeUndefined();
    expect(typeof location.locationWhenInUsePermission).toBe('string');
  });

  it('FR-007 audio records in the foreground only and the picker never asks for the camera', () => {
    const audio = pluginOptions('expo-audio') ?? {};
    expect(audio.enableBackgroundRecording).toBe(false);
    expect(audio.enableBackgroundPlayback).toBe(false);
    expect(typeof audio.microphonePermission).toBe('string');
    expect(pluginOptions('expo-image-picker')?.cameraPermission).toBe(false);
  });

  it('FR-007 the native module mocks load for the report tests', async () => {
    await expect(Location.getCurrentPositionAsync({})).resolves.toMatchObject({
      coords: { latitude: expect.any(Number), longitude: expect.any(Number) },
    });
    await expect(ImagePicker.launchImageLibraryAsync({})).resolves.toMatchObject({
      canceled: true,
    });
    await expect(Audio.requestRecordingPermissionsAsync()).resolves.toMatchObject({
      granted: true,
    });
    const file = new File('file:///cache/note.m4a');
    file.delete();
    expect(file.exists).toBe(false);
  });
});
