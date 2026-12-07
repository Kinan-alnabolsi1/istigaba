// Report attachments (design 03, 04; owner Q3). Photos open in an in-app viewer from the signed
// `download_url`; video and audio open in the system app. No voice duration: AttachmentOut has none
// (S7-G8). Nothing is downloaded or stored by the app. The viewer has no design (plan §7.3).
import {
  FormMessage,
  ImageIcon,
  Mic,
  Text,
  Video,
  X,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { openExternalUrl } from '../../../services/external-links';
import type { MissionAttachment } from '../api/missions.api';

const ICON: Record<MissionAttachment['file_type'], LucideIcon> = {
  image: ImageIcon,
  video: Video,
  audio: Mic,
};

function PhotoViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
        <View className="flex-row justify-end px-2 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile:missions.detail.closeViewer')}
            onPress={onClose}
            hitSlop={8}
            className="min-h-11 min-w-11 items-center justify-center"
          >
            <X size={26} color={tokens.foreground} strokeWidth={2} />
          </Pressable>
        </View>
        <Image
          testID="attachment-viewer-image"
          accessible
          accessibilityLabel={t('mobile:missions.detail.attachmentType.image')}
          source={{ uri: url }}
          resizeMode="contain"
          className="flex-1"
        />
      </SafeAreaView>
    </Modal>
  );
}

export function AttachmentsBlock({ attachments }: { attachments: MissionAttachment[] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const [viewing, setViewing] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  if (attachments.length === 0) {
    return (
      <View className="flex-row items-center gap-2 px-1">
        <ImageIcon size={18} color={tokens['text-secondary']} strokeWidth={2} />
        <Text
          variant="body"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {t('mobile:missions.detail.noAttachments')}
        </Text>
      </View>
    );
  }

  const open = async (file: MissionAttachment) => {
    setFailed(false);
    if (file.file_type === 'image') {
      setViewing(file.download_url);
      return;
    }
    setFailed(!(await openExternalUrl(file.download_url)));
  };

  // "Photo", or "Photo 2" when the report has more than one of the same kind.
  const totals = new Map<string, number>();
  for (const file of attachments) totals.set(file.file_type, (totals.get(file.file_type) ?? 0) + 1);
  const seen = new Map<string, number>();

  return (
    <View className="gap-2">
      <Text
        variant="label"
        accessibilityRole="header"
        className="px-1 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {t('mobile:missions.detail.attachments')}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {attachments.map((file) => {
          const n = (seen.get(file.file_type) ?? 0) + 1;
          seen.set(file.file_type, n);
          const kind = t(`mobile:missions.detail.attachmentType.${file.file_type}`);
          const label = (totals.get(file.file_type) ?? 0) > 1 ? `${kind} ${n}` : kind;
          const Icon = ICON[file.file_type];
          return (
            <Pressable
              key={file.id}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityHint={t(
                file.file_type === 'image'
                  ? 'mobile:missions.detail.viewPhotoHint'
                  : 'mobile:missions.detail.openExternalHint',
              )}
              onPress={() => void open(file)}
              className="min-h-[64px] min-w-[76px] items-center justify-center gap-1 rounded-lg bg-muted px-3"
            >
              <Icon size={22} color={tokens.foreground} strokeWidth={2} />
              <Text variant="caption" weight={600} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {failed ? (
        <FormMessage tone="danger" message={t('mobile:missions.detail.attachmentFailed')} />
      ) : null}
      {viewing ? <PhotoViewer url={viewing} onClose={() => setViewing(null)} /> : null}
    </View>
  );
}
