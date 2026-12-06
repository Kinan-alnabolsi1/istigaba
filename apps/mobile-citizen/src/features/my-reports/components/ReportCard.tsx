// One row of "My reports" (design 04): type, category, status, location text, date · source and the
// "identity hidden" badge for anonymous reports.
import { MapPin, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { CitizenReportSummary } from '../api/myReports.api';
import { presentText } from '../format';
import { useReportDates } from '../hooks/useReportDates';
import { IdentityHiddenBadge } from './IdentityHiddenBadge';
import { StatusBadge } from './StatusBadge';

export function ReportCard({
  report,
  onPress,
}: {
  report: CitizenReportSummary;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const { day } = useReportDates();
  const separator = lang === 'ar' ? '، ' : ', ';
  // An SOS has no location text; the summary has no coordinates either (S5 Q4), so no line is shown.
  const address = presentText(report.location_text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${report.report_type.name}${separator}${t(`reports:status.${report.status}`)}`}
      onPress={onPress}
      className="gap-2 rounded-lg border border-border bg-card p-4"
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text variant="title-sm" className="text-start">
            {report.report_type.name}
          </Text>
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {report.report_type.category}
          </Text>
        </View>
        <StatusBadge status={report.status} />
      </View>
      {address ? (
        <View className="flex-row items-center gap-1.5">
          <MapPin size={16} color={tokens['text-secondary']} strokeWidth={2} />
          <Text variant="body" className="flex-1 text-start" numberOfLines={1}>
            {address}
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-center gap-3">
        <Text
          variant="caption"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {`${day(report.created_at)} · ${t(`mobile:reports.source.${report.source}`)}`}
        </Text>
        {report.is_anonymous ? <IdentityHiddenBadge /> : null}
      </View>
    </Pressable>
  );
}
