// Report tracking (FR-010, FR-009, design 05): summary, close reason (D-26), status timeline and the
// attachments as metadata. Own reports only: anything else is 404 "not found".
// S5: an SOS shows "Location attached" + coordinates or "No location" from `location` (decision 7).
// A missing or blank address or description is left out, never shown as an empty row.
// S9 P2: "Chat with the operations room" at the bottom (design 05) once the report is loaded,
// also for a closed report, where the chat is read-only (owner Q7, D-18).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, MapPin, MessageSquare, Text, useTokens } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackHeader } from '../../../components/BackHeader';
import { Screen } from '../../../components/Screen';
import { useMessageText } from '../../../lib/messages';
import type { CitizenReport } from '../api/myReports.api';
import { AttachmentsCard } from '../components/AttachmentsCard';
import { IdentityHiddenBadge } from '../components/IdentityHiddenBadge';
import { LocationStatusLine } from '../components/LocationStatusLine';
import { SeverityBadge } from '../components/SeverityBadge';
import { Timeline } from '../components/Timeline';
import { presentText, shortId } from '../format';
import { useMyReport } from '../hooks/useMyReports';
import { useReportDates } from '../hooks/useReportDates';

function SummaryCard({ report }: { report: CitizenReport }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const via = t('mobile:reports.detail.via', {
    source: t(`mobile:reports.source.${report.source}`),
  });
  const address = presentText(report.location_text);
  const description = presentText(report.description);
  return (
    <View testID="report-summary" className="gap-2 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start gap-3">
        <Text variant="title-md" className="flex-1 text-start">
          {report.report_type.name}
        </Text>
        {report.severity ? <SeverityBadge level={report.severity} /> : null}
      </View>
      <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {`${report.report_type.category} · ${via}`}
      </Text>
      {address ? (
        <View testID="report-address" className="flex-row items-center gap-1.5">
          <MapPin size={16} color={tokens['text-secondary']} strokeWidth={2} />
          <Text
            variant="body"
            className="flex-1 text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {address}
          </Text>
        </View>
      ) : null}
      {/* Owner decision 7: an SOS has no address of its own, so it says whether coordinates were sent. */}
      {report.source === 'sos' ? <LocationStatusLine location={report.location} /> : null}
      {description ? (
        <Text variant="body" className="text-start">
          {description}
        </Text>
      ) : null}
      {report.is_anonymous ? <IdentityHiddenBadge /> : null}
    </View>
  );
}

/** D-26: the closing reason is shown to the citizen after closure (no design, needs review). */
function CloseReasonCard({ report }: { report: CitizenReport }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { day } = useReportDates();
  return (
    <View className="gap-2 rounded-lg border border-border bg-card p-4">
      <Text variant="title-sm" accessibilityRole="header" className="text-start">
        {t('mobile:reports.detail.closeReason')}
      </Text>
      {report.close_reason ? (
        <Text variant="body" className="text-start">
          {report.close_reason}
        </Text>
      ) : null}
      {report.closed_at ? (
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {`${t('mobile:reports.detail.closedAt')}: ${day(report.closed_at)}`}
        </Text>
      ) : null}
    </View>
  );
}

export function ReportDetailScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const report = useMyReport(id);
  const reference = id ? shortId(id) : undefined;
  // The chat opens only for a report the caller owns, i.e. once it has loaded.
  const chatReportId = report.data?.id;

  let body;
  if (report.data) {
    const data = report.data;
    body = (
      <>
        <SummaryCard report={data} />
        {data.status === 'closed' && (data.close_reason || data.closed_at) ? (
          <CloseReasonCard report={data} />
        ) : null}
        <Timeline timeline={data.timeline} status={data.status} />
        <AttachmentsCard attachments={data.attachments} />
      </>
    );
  } else if (report.isError) {
    const notFound = (report.error as { status?: number }).status === 404;
    const error = toFormErrors(report.error, 'other').form;
    body = notFound ? (
      <FormMessage tone="info" message={t('mobile:reports.detail.notFound')} />
    ) : (
      <View className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:reports.detail.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button
          variant="outline"
          label={t('mobile:reports.form.retry')}
          onPress={() => void report.refetch()}
        />
      </View>
    );
  } else {
    body = (
      <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:reports.detail.tracking')}
        trailing={reference ? `‎#${reference}` : undefined}
        trailingLabel={
          reference ? t('mobile:reports.detail.reference', { id: reference }) : undefined
        }
        onBack={() => router.back()}
      />
      <Screen
        header
        footer={
          chatReportId ? (
            <Button
              testID="open-chat"
              icon={MessageSquare}
              label={t('mobile:chat.open')}
              onPress={() =>
                router.push({ pathname: '/chat/[reportId]', params: { reportId: chatReportId } })
              }
            />
          ) : null
        }
      >
        {body}
      </Screen>
    </View>
  );
}
