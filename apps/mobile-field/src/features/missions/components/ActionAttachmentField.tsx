// "One attachment (optional)" of the field action form (design 06, owner Q11). With a photo: an image
// tile, the file name, the size (when the platform reported it) and a remove button. Without one: an
// outlined "Add a photo" button (no design). Picker refusals and the server's 422 on `attachment`
// appear under it. While the report is sending the photo cannot be removed or replaced.
import type { Message } from '@istigaba/mobile-auth';
import { Button, FormMessage, ImageIcon, Text, Trash2, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import { formatMb } from '../actionAttachment';

export interface AttachedPhoto {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
}

export function ActionAttachmentField({
  photo,
  error,
  busy,
  onAdd,
  onRemove,
}: {
  photo: AttachedPhoto | null;
  error: Message | null;
  busy: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  return (
    <View className="gap-1.5">
      <Text variant="label" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:missions.action.attachment')}
      </Text>
      {photo ? (
        <View
          testID="field-action-attachment"
          className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-3"
        >
          <View className="h-11 w-11 items-center justify-center rounded-md bg-muted">
            <ImageIcon size={20} color={tokens.foreground} strokeWidth={2} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text variant="body" weight={700} numberOfLines={1} className="text-start">
              {photo.name}
            </Text>
            {photo.size !== null ? (
              <Text
                variant="caption"
                className="text-start"
                style={{ color: tokens['text-secondary'] }}
              >
                {t('mobile:missions.action.sizeMb', { size: formatMb(photo.size) })}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile:missions.action.removeAttachment')}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={onRemove}
            hitSlop={8}
            className="min-h-11 min-w-11 items-center justify-center"
          >
            <Trash2
              size={22}
              color={busy ? tokens['text-disabled'] : tokens['danger-text']}
              strokeWidth={2}
            />
          </Pressable>
        </View>
      ) : (
        <Button
          variant="outline"
          icon={ImageIcon}
          label={t('mobile:missions.action.addPhoto')}
          disabled={busy}
          onPress={onAdd}
        />
      )}
      {error ? <FormMessage tone="danger" message={text(error)} /> : null}
    </View>
  );
}
