// Home "Your active report" (design 01): the newest report that is not closed. Hidden when there is
// none, while loading and on error (the home screen stays usable).
import { Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { presentText } from '../format';
import { useActiveReport } from '../hooks/useMyReports';
import { StatusBadge } from './StatusBadge';

export function ActiveReportCard() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const active = useActiveReport();
  const report = active.data;
  if (!report) return null;

  // Q4 (S5): the summary has no coordinates (gap S5-G3), so an SOS shows no location line here, and
  // nothing is inferred from other fields. Only a real, non-blank location text joins the title.
  const address = presentText(report.location_text);
  const title = address ? `${report.report_type.name} · ${address}` : report.report_type.name;
  const label = t('mobile:reports.home.activeReport');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${title}, ${t(`reports:status.${report.status}`)}`}
      onPress={() => router.push({ pathname: '/reports/[id]', params: { id: report.id } })}
      className="gap-3 rounded-lg border border-border bg-card p-4"
    >
      <View className="flex-row items-center gap-3">
        <Text
          variant="caption"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {label}
        </Text>
        <StatusBadge status={report.status} />
      </View>
      <Text variant="title-sm" className="text-start" numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}
