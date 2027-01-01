import { Button, FormMessage, Text, ImageIcon, CircleCheck, User, useTokens } from '@istigaba/ui';
import { File, Paths } from 'expo-file-system';
import * as Picker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, View } from 'react-native';

export type IdentityImagesValue = { id_front?: string; id_back?: string; portrait?: string };
const labels = { id_front: 'front', id_back: 'back', portrait: 'portrait' } as const;

export function IdentityImages({
  value,
  change,
  includePortrait = false,
  disabled = false,
}: {
  value: IdentityImagesValue;
  change: (next: IdentityImagesValue) => void;
  includePortrait?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const picking = useRef(false);
  const [error, setError] = useState(false);
  async function select(key: keyof IdentityImagesValue) {
    if (picking.current || disabled) return;
    picking.current = true;
    setError(false);
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        legacy: Platform.OS === 'android' && Number(Platform.Version) < 30,
        base64: true,
        exif: false,
        quality: 0.82,
        preferredAssetRepresentationMode:
          Picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (
        asset?.uri.startsWith(Paths.cache.uri) &&
        asset.uri.includes('/ImagePicker/') &&
        !asset.uri.includes('..')
      ) {
        const file = new File(asset.uri);
        if (file.exists) file.delete();
      }
      if (
        !asset?.base64 ||
        asset.base64.length > 5592408 ||
        asset.width * asset.height > 16000000
      ) {
        setError(true);
        return;
      }
      change({ ...value, [key]: asset.base64 });
    } catch {
      setError(true);
    } finally {
      picking.current = false;
    }
  }
  return (
    <View className="gap-3">
      <Text variant="body-lg" className="text-start">
        {t('common:identity.docIntro')}
      </Text>
      {error ? <FormMessage tone="danger" message={t('common:identity.imageError')} /> : null}
      {(['id_front', 'id_back', 'portrait'] as const)
        .filter((key) => key !== 'portrait' || includePortrait)
        .map((key) => {
          const asset = value[key];
          const Icon = key === 'portrait' ? User : ImageIcon;
          const title = t(`common:identity.${labels[key]}`);
          return (
            <View key={key}>
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                accessibilityLabel={title}
                accessibilityHint={t(asset ? 'common:identity.attached' : 'common:identity.choose')}
                onPress={() => void select(key)}
                className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3 active:bg-muted"
              >
                {asset ? (
                  <Image
                    accessible={false}
                    source={{ uri: 'data:image/jpeg;base64,' + asset }}
                    style={{ width: 60, height: 48, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                ) : (
                  <View className="h-12 w-14 items-center justify-center rounded-lg bg-muted">
                    <Icon size={24} color={tokens['text-secondary']} />
                  </View>
                )}
                <View className="flex-1 gap-1">
                  <Text className="text-start" variant="title-sm">
                    {title}
                  </Text>
                  <Text
                    variant="caption"
                    weight={600}
                    style={{ color: tokens.link }}
                    className="text-start"
                  >
                    {t(asset ? 'common:identity.attached' : 'common:identity.choose')}
                  </Text>
                </View>
                {asset ? <CircleCheck size={21} color={tokens['callout-success-fg']} /> : null}
              </Pressable>
              {key === 'portrait' && asset ? (
                <Button
                  variant="outline"
                  disabled={disabled}
                  label={t('common:identity.removePortrait')}
                  onPress={() => {
                    const next = { ...value };
                    delete next.portrait;
                    change(next);
                  }}
                />
              ) : null}
            </View>
          );
        })}
      <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t(includePortrait ? 'common:identity.notice' : 'common:identity.check')}
      </Text>
    </View>
  );
}
