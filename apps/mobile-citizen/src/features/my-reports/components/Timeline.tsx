// Status timeline (design 05): the entries in time order with their times, the last one marked
// "Current status", then the forward states greyed out (none after `closed`). Done entries carry a
// check, the current one a ring and a text label, pending ones a hollow circle: never colour alone.
import { Check, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { ReportStatus, TimelineEntry } from '../api/myReports.api';
import { forwardStatuses, isSameDay, sortTimeline } from '../format';
import { useReportDates } from '../hooks/useReportDates';

type Kind = 'done' | 'current' | 'pending';

function Dot({ kind }: { kind: Kind }) {
  const tokens = useTokens();
  if (kind === 'done') {
    return (
      <View
        className="h-5 w-5 items-center justify-center rounded-full"
        style={{ backgroundColor: tokens['timeline-done'] }}
      >
        <Check size={13} color={tokens.card} strokeWidth={3} />
      </View>
    );
  }
  if (kind === 'current') {
    return (
      <View
        className="h-6 w-6 items-center justify-center rounded-full border-[3px]"
        style={{
          backgroundColor: tokens['timeline-done'],
          borderColor: tokens['timeline-current-ring'],
        }}
      >
        <View className="h-2 w-2 rounded-full" style={{ backgroundColor: tokens.card }} />
      </View>
    );
  }
  return (
    <View
      className="h-5 w-5 rounded-full border-[1.5px]"
      style={{ borderColor: tokens['timeline-pending'] }}
    />
  );
}

function Row({
  status,
  kind,
  time,
  last,
  nextDone,
}: {
  status: ReportStatus;
  kind: Kind;
  time?: string | undefined;
  last: boolean;
  /** The segment below this dot leads to a reached state. */
  nextDone: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const separator = useLang() === 'ar' ? '، ' : ', ';
  const label = t(`reports:status.${status}`);
  const current = t('mobile:reports.detail.currentStatus');
  return (
    <View
      testID={`timeline-${kind}-${status}`}
      accessible
      accessibilityLabel={[label, time, kind === 'current' ? current : null]
        .filter(Boolean)
        .join(separator)}
      className="flex-row gap-3"
    >
      <View className="w-6 items-center">
        <Dot kind={kind} />
        {last ? null : (
          <View
            className="min-h-3 w-0.5 flex-1"
            style={{
              backgroundColor: nextDone ? tokens['timeline-done'] : tokens['timeline-line'],
            }}
          />
        )}
      </View>
      <View className={`flex-1 flex-row items-start gap-2 ${last ? '' : 'pb-3'}`}>
        <View className="flex-1">
          <Text
            variant="body"
            weight={kind === 'pending' ? 400 : 600}
            className="text-start"
            style={kind === 'pending' ? { color: tokens['muted-foreground'] } : undefined}
          >
            {label}
          </Text>
          {kind === 'current' ? (
            <Text variant="caption" weight={600} className="text-start">
              {current}
            </Text>
          ) : null}
        </View>
        {time ? (
          <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
            {time}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function Timeline({
  timeline,
  status,
}: {
  timeline: readonly TimelineEntry[];
  status: ReportStatus;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { time, date } = useReportDates();
  const entries = sortTimeline(timeline);
  const latest = entries.at(-1);
  // The report's current status leads; an entry list that lags behind it still shows it as current.
  const current = latest?.status === status ? latest : undefined;
  const reached = current ? entries.slice(0, -1) : entries;
  const ahead = forwardStatuses(status);
  const anchor = latest ? new Date(latest.changed_at) : null;
  const when = (iso: string) =>
    anchor && isSameDay(new Date(iso), anchor) ? time(iso) : `${date(iso)} ${time(iso)}`;
  const header = latest
    ? isSameDay(new Date(latest.changed_at), new Date())
      ? t('mobile:reports.detail.todayDate', { date: date(latest.changed_at) })
      : date(latest.changed_at)
    : null;

  const rows: { status: ReportStatus; kind: Kind; time?: string }[] = [
    ...reached.map((e) => ({ status: e.status, kind: 'done' as const, time: when(e.changed_at) })),
    current
      ? { status, kind: 'current' as const, time: when(current.changed_at) }
      : { status, kind: 'current' as const },
    ...ahead.map((s) => ({ status: s, kind: 'pending' as const })),
  ];

  return (
    <View className="gap-4 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-center gap-2">
        <Text variant="title-sm" accessibilityRole="header" className="flex-1 text-start">
          {t('mobile:reports.detail.timeline')}
        </Text>
        {header ? (
          <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
            {header}
          </Text>
        ) : null}
      </View>
      <View>
        {rows.map((row, index) => (
          <Row
            key={`${row.status}-${index}`}
            status={row.status}
            kind={row.kind}
            time={row.time}
            last={index === rows.length - 1}
            nextDone={rows[index + 1]?.kind !== 'pending'}
          />
        ))}
      </View>
    </View>
  );
}
