// One active mission (design 02): type, "category · #SHORTID", severity chip, location text, mission
// status chip and "Assigned today 22:45". A press opens the mission detail (P2).
// Only the report type, severity, location text, mission status, report id and assigned time are
// read: no reporter field exists in FieldAssignmentSummary, and any extra payload field is never
// drawn or announced (H1, NFR-013).
import { MapPin, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { formatDay, formatTime, isSameDay } from '../../../lib/dates';
import { textDirection } from '../../notifications';
import type { MissionSummary } from '../api/missions.api';
import { presentText, reportReference } from '../format';
import { MissionStatusBadge } from './MissionStatusBadge';
import { SeverityBadge, useSeverityLabel } from './SeverityBadge';

function useAssignedText(): (iso: string) => string {
  const { t } = useTranslation();
  const lang = useLang();
  return (iso) =>
    isSameDay(new Date(iso), new Date())
      ? t('mobile:missions.assignedToday', { time: formatTime(iso, lang) })
      : t('mobile:missions.assignedOn', {
          date: `${formatDay(iso, lang)} ${formatTime(iso, lang)}`,
        });
}

export function MissionCard({
  mission,
  onPress,
}: {
  mission: MissionSummary;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const severityLabel = useSeverityLabel();
  const assignedText = useAssignedText();
  const { report } = mission;
  const reference = `${report.report_type.category} · ${reportReference(mission.report_id)}`;
  const location = presentText(report.location_text);
  const assigned = assignedText(mission.assigned_at);
  const status = t(`mobile:missions.status.${mission.mission_status}`);
  const separator = lang === 'ar' ? '، ' : ', ';
  const label = [
    report.report_type.name,
    reference,
    severityLabel(report.severity),
    location,
    status,
    assigned,
  ]
    .filter(Boolean)
    .join(separator);

  return (
    <Pressable
      testID={`mission-${mission.id}`}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="gap-2 rounded-lg border border-border bg-card p-4"
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text variant="title-sm" weight={700} className="text-start">
            {report.report_type.name}
          </Text>
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {reference}
          </Text>
        </View>
        <SeverityBadge level={report.severity} />
      </View>
      {location ? (
        <View testID="mission-location" className="flex-row items-start gap-1.5">
          <MapPin size={16} color={tokens['text-secondary']} strokeWidth={2} />
          <Text
            variant="body"
            className="flex-1 text-start"
            style={{ writingDirection: textDirection(location) }}
          >
            {location}
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-center justify-between gap-3">
        <MissionStatusBadge status={mission.mission_status} />
        <Text
          variant="caption"
          className="flex-shrink text-end"
          style={{ color: tokens['text-secondary'] }}
        >
          {assigned}
        </Text>
      </View>
    </Pressable>
  );
}
