// Mission summary card. Active view (design 03, 04, 05): type, severity, "category · #SHORTID",
// description (server text keeps its own direction) and the reporter row. Compact view for completed
// and cancelled missions (design 07): the location line replaces description and reporter.
import { MapPin, Text, useTokens } from '@istigaba/ui';
import { View } from 'react-native';
import { textDirection } from '../../../lib/textDirection';
import type { MissionDetail } from '../api/missions.api';
import { isTerminal, presentText, reportReference } from '../format';
import { ReporterRow } from './ReporterRow';
import { SeverityBadge } from './SeverityBadge';

export function MissionSummaryCard({ mission }: { mission: MissionDetail }) {
  const tokens = useTokens();
  const { report } = mission;
  const compact = isTerminal(mission.mission_status);
  const description = presentText(mission.description);
  const location = presentText(report.location_text);
  return (
    <View testID="mission-summary" className="gap-2 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start gap-3">
        <Text variant="title-md" weight={700} className="flex-1 text-start">
          {report.report_type.name}
        </Text>
        <SeverityBadge level={report.severity} />
      </View>
      <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {`${report.report_type.category} · ${reportReference(mission.report_id)}`}
      </Text>
      {compact ? (
        location ? (
          <View className="flex-row items-start gap-1.5">
            <MapPin size={16} color={tokens['text-secondary']} strokeWidth={2} />
            <Text
              variant="body"
              className="flex-1 text-start"
              style={{ color: tokens['text-secondary'], writingDirection: textDirection(location) }}
            >
              {location}
            </Text>
          </View>
        ) : null
      ) : (
        <>
          {description ? (
            <Text
              testID="mission-description"
              variant="body"
              className="text-start"
              style={{ writingDirection: textDirection(description) }}
            >
              {description}
            </Text>
          ) : null}
          <View className="mt-1 border-t border-border pt-3">
            <ReporterRow reporter={mission.reporter} />
          </View>
        </>
      )}
    </View>
  );
}
