// Photo and video attachments (FR-007, D-24): added items as tiles with a remove button, then the add
// tiles. Limit and server errors are shown as text; an item with an error also gets a red border.
import type { Message } from '@istigaba/mobile-auth';
import { ImageIcon, Text, useTokens, Video, X, type LucideIcon } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import type { MediaKind } from '../../../services/media';
import { ATTACHMENT_LIMITS, type LocalAttachment } from '../attachment-limits';

const TILE = 72;
const MB = 1024 * 1024;

export function useFileSize(): (bytes: number) => string {
  const { t } = useTranslation();
  return (bytes) =>
    bytes >= MB
      ? t('mobile:reports.detail.sizeMb', { size: (bytes / MB).toFixed(1) })
      : t('mobile:reports.detail.sizeKb', { size: Math.max(1, Math.round(bytes / 1024)) });
}

function AddTile({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const tokens = useTokens();
  const color = disabled ? tokens['text-disabled'] : tokens.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="items-center justify-center gap-1 rounded-md border-[1.5px] border-dashed border-border bg-card"
      style={{ width: TILE, height: TILE }}
    >
      <Icon size={22} color={color} strokeWidth={2} />
      <Text variant="caption" weight={600} style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

function ItemTile({
  item,
  index,
  error,
  onRemove,
}: {
  item: LocalAttachment;
  index: number;
  error: boolean;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const fileSize = useFileSize();
  const kind = t(`mobile:reports.attachmentKind.${item.kind}`);
  const border = error ? 'border-2 border-destructive' : 'border border-border';
  return (
    <View className="items-center gap-1" style={{ width: TILE }}>
      <View
        className={`items-center justify-center overflow-hidden rounded-md bg-surface-tint ${border}`}
        style={{ width: TILE, height: TILE }}
      >
        {item.kind === 'image' ? (
          <Image
            source={{ uri: item.uri }}
            style={{ width: TILE, height: TILE }}
            accessibilityLabel={`${kind} ${index + 1}`}
          />
        ) : (
          <Video size={26} color={tokens['callout-info-fg']} strokeWidth={2} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mobile:reports.form.removeAttachmentNamed', {
            kind,
            index: index + 1,
          })}
          onPress={onRemove}
          hitSlop={8}
          className="absolute end-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-card"
        >
          <X size={14} color={tokens.foreground} strokeWidth={2.5} />
        </Pressable>
      </View>
      <Text variant="caption" numberOfLines={1} style={{ color: tokens['text-secondary'] }}>
        {fileSize(item.size)}
      </Text>
    </View>
  );
}

export function AttachmentsField({
  items,
  error,
  itemErrors,
  onAdd,
  onRemove,
  disabled = false,
}: {
  items: LocalAttachment[];
  error: Message | null;
  /** Server messages per item index (`attachments.N`, gap G2). */
  itemErrors: Record<number, string>;
  onAdd: (kind: MediaKind) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const full = items.length >= ATTACHMENT_LIMITS.maxCount;
  const addDisabled = full || disabled;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="label" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:reports.form.attachments')}
        </Text>
        <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:reports.form.attachmentsCount', {
            count: items.length,
            max: ATTACHMENT_LIMITS.maxCount,
          })}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {items.map((item, index) => (
          <ItemTile
            key={item.id}
            item={item}
            index={index}
            error={itemErrors[index] !== undefined}
            onRemove={() => onRemove(item.id)}
          />
        ))}
        <AddTile
          icon={ImageIcon}
          label={t('mobile:reports.form.addPhoto')}
          onPress={() => onAdd('image')}
          disabled={addDisabled}
        />
        <AddTile
          icon={Video}
          label={t('mobile:reports.form.addVideo')}
          onPress={() => onAdd('video')}
          disabled={addDisabled}
        />
      </View>
      {items.map((item, index) =>
        itemErrors[index] !== undefined ? (
          <View key={item.id} className="flex-row gap-1">
            <Text variant="caption" weight={600} style={{ color: tokens['danger-text'] }}>
              {`${t(`mobile:reports.attachmentKind.${item.kind}`)} ${index + 1}:`}
            </Text>
            <Text
              testID={`attachment-error-${index}`}
              variant="caption"
              className="flex-1 text-start"
              style={{ color: tokens['danger-text'] }}
            >
              {itemErrors[index]}
            </Text>
          </View>
        ) : null,
      )}
      {error ? (
        <Text
          variant="caption"
          accessibilityLiveRegion="polite"
          className="text-start"
          style={{ color: tokens['danger-text'] }}
        >
          {text(error)}
        </Text>
      ) : null}
    </View>
  );
}
