// One mission card. Active (design 02): type, "category · #SHORTID", severity chip, location text,
// mission status chip and "Assigned today 22:45". History (design 08, TB-S7-3): the same card with the
// completion or cancellation time ("Today 23:28", "Yesterday 09:40", "14 Nov 16:22"; S7-G4), and a
// cancelled card adds the neutral Q7 note. A press opens the mission detail (P2).
// Only the report type, severity, location text, mission status, report id and the mission times are
// read: no reporter field exists in FieldAssignmentSummary, and any extra payload field is never
// drawn or announced (H1, NFR-013).
import { FormMessage, MapPin, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { formatDay, formatTime, isSameDay } from '../../../lib/dates';
import { textDirection } from '../../../lib/textDirection';
import type { MissionSummary } from '../api/missions.api';
import { isTerminal, presentText, reportReference } from '../format';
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

/** "Today 23:28" / "Yesterday 09:40" / "14 Nov 16:22": when a finished mission ended (design 08). */
function useEndedText(): (iso: string) => string {
  const { t } = useTranslation();
  const lang = useLang();
  return (iso) => {
    const date = new Date(iso);
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const time = formatTime(iso, lang);
    if (isSameDay(date, now)) return t('mobile:missions.endedToday', { time });
    if (isSameDay(date, yesterday)) return t('mobile:missions.endedYesterday', { time });
    return `${formatDay(iso, lang)} ${time}`;
  };
}

/** The time line of a card: the end time of a finished mission, otherwise the assignment time. */
function useTimeText(): (mission: MissionSummary) => string {
  const assignedText = useAssignedText();
  const endedText = useEndedText();
  return (mission) => {
    const ended = isTerminal(mission.mission_status)
      ? (mission.completed_at ?? mission.cancelled_at)
      : null;
    return ended ? endedText(ended) : assignedText(mission.assigned_at);
  };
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
  const timeText = useTimeText();
  const { report } = mission;
  const reference = `${report.report_type.category} · ${reportReference(mission.report_id)}`;
  const location = presentText(report.location_text);
  const assigned = timeText(mission);
  const cancelled = mission.mission_status === 'cancelled';
  const status = t(`mobile:missions.status.${mission.mission_status}`);
  const separator = lang === 'ar' ? '، ' : ', ';
  const label = [
    report.report_type.name,
    reference,
    severityLabel(report.severity),
    location,
    status,
    assigned,
    cancelled ? t('mobile:missions.detail.cancelledNotice') : null,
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
      {cancelled ? (
        // Q7: neutral (the cause may be a reassignment D-01 or an early close D-03).
        <View className="border-t border-border pt-2">
          <FormMessage tone="info" message={t('mobile:missions.detail.cancelledNotice')} />
        </View>
      ) : null}
    </Pressable>
  );
}
