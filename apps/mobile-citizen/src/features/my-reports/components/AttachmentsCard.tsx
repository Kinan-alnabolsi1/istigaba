// Attachments as metadata rows: kind, size and upload time (no design, needs review). Files are not
// opened from download_url in S3 (S3-mobile scope).
import { ImageIcon, Mic, Text, useTokens, Video, type LucideIcon } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useFileSize } from '../../../lib/format';
import type { AttachmentOut } from '../api/myReports.api';
import { useReportDates } from '../hooks/useReportDates';

const ICON: Record<AttachmentOut['file_type'], LucideIcon> = {
  image: ImageIcon,
  video: Video,
  audio: Mic,
};

export function AttachmentsCard({ attachments }: { attachments: readonly AttachmentOut[] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const fileSize = useFileSize();
  const { day } = useReportDates();
  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <Text variant="title-sm" accessibilityRole="header" className="text-start">
        {t('mobile:reports.detail.attachments')}
      </Text>
      {attachments.length === 0 ? (
        <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:reports.detail.noAttachments')}
        </Text>
      ) : (
        attachments.map((item) => {
          const Icon = ICON[item.file_type];
          return (
            <View key={item.id} className="flex-row items-center gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-input-m bg-muted">
                <Icon size={20} color={tokens['text-secondary']} strokeWidth={2} />
              </View>
              <View className="flex-1">
                <Text variant="body" weight={600} className="text-start">
                  {t(`mobile:reports.attachmentKind.${item.file_type}`)}
                </Text>
                <Text
                  variant="caption"
                  className="text-start"
                  style={{ color: tokens['text-secondary'] }}
                >
                  {day(item.uploaded_at)}
                </Text>
              </View>
              {item.size_bytes != null ? (
                <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
                  {fileSize(item.size_bytes)}
                </Text>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}
