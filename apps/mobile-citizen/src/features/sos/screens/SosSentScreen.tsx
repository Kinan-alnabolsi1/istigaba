// "SOS sent" (FR-006, design 07). Reached only by `router.replace` from the countdown after a 201
// or a 200 replay, so Back (arrow or Android) goes home and never to the countdown.
//
// It shows the report the send cached (`CitizenReport` from the response), so it makes no request of
// its own. From design 07: success mark, title, body, summary card (stored Arabic type name, short id,
// severity and status badges, time), location card, "Chat with the operations room" (S9 P2) and
// "Track report status".
// Hidden on purpose: the map (S3 D3: no MapLibre before an EAS dev build).
// No place name (no reverse geocoding): coordinates only.
// Not in the mockups (no design, needs review): the location card when the report has no location.
import { Button, Check, CircleAlert, MapPin, MessageSquare, Text, useTokens } from '@istigaba/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '../../../components/BackHeader';
import { SeverityBadge, StatusBadge, shortId, useMyReport, useReportDates } from '../../my-reports';
import type { CitizenReport } from '../api/sos.api';
import { formatSosPoint } from '../components/LocationPanel';

function SummaryCard({ report }: { report: CitizenReport }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { day } = useReportDates();
  const reference = shortId(report.id);
  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <Text variant="title-sm" className="flex-1 text-start">
          {report.report_type.name}
        </Text>
        <Text
          variant="body"
          accessibilityLabel={t('mobile:reports.detail.reference', { id: reference })}
          style={{ color: tokens['text-secondary'] }}
        >
          {`‎#${reference}`}
        </Text>
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        {report.severity ? <SeverityBadge level={report.severity} /> : null}
        <StatusBadge status={report.status} />
      </View>
      <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {day(report.created_at)}
      </Text>
    </View>
  );
}

/** "Location sent" + coordinates, or "Sent without a location" (no design, needs review). */
function LocationCard({ report }: { report: CitizenReport }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const point = report.location ?? null;
  const title = point ? t('mobile:sos.sent.locationSent') : t('mobile:sos.sent.noLocation');
  const detail = point ? formatSosPoint(point) : t('mobile:sos.location.unavailable');
  const Icon = point ? MapPin : CircleAlert;
  return (
    <View
      testID={point ? 'sos-sent-location' : 'sos-sent-no-location'}
      accessible
      accessibilityLabel={`${title}. ${detail}`}
      className="flex-row items-start gap-3 rounded-lg border border-border bg-card p-4"
    >
      <Icon
        size={22}
        color={point ? tokens['danger-text'] : tokens['text-secondary']}
        strokeWidth={2}
      />
      <View className="flex-1 gap-0.5">
        <Text variant="title-sm" className="text-start">
          {title}
        </Text>
        <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

export function SosSentScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // The send wrote this report to the cache a moment ago: no refetch on mount.
  const report = useMyReport(id, { staleTime: 60_000 });
  const data = report.data;

  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  // Only while this screen is focused: tracking, opened from here, keeps its own Back.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        goHome();
        return true;
      });
      return () => subscription.remove();
    }, [goHome]),
  );

  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:sos.sent.header')}
        backLabel={t('mobile:sos.errors.backHome')}
        onBack={goHome}
      />
      <SafeAreaView className="flex-1" edges={['bottom']}>
        <ScrollView contentContainerClassName="grow gap-4 p-4">
          <View className="items-center gap-3 pb-1 pt-4">
            <View
              className="h-[88px] w-[88px] items-center justify-center rounded-full"
              style={{ backgroundColor: tokens['callout-success-bg'] }}
            >
              <Check size={40} color={tokens['callout-success-fg']} strokeWidth={2.5} />
            </View>
            <Text variant="headline" accessibilityRole="header" className="text-center">
              {t('mobile:sos.sent.title')}
            </Text>
            <Text
              variant="body-lg"
              className="text-center"
              style={{ color: tokens['text-secondary'] }}
            >
              {t('mobile:sos.sent.body')}
            </Text>
          </View>
          {data ? (
            <>
              <SummaryCard report={data} />
              <LocationCard report={data} />
            </>
          ) : (
            <Text className="text-center" style={{ color: tokens['text-secondary'] }}>
              {t('common:loading')}
            </Text>
          )}
        </ScrollView>
        {id ? (
          <View className="gap-3 px-4 pb-4">
            <Button
              testID="open-chat"
              icon={MessageSquare}
              label={t('mobile:chat.open')}
              onPress={() =>
                router.push({ pathname: '/chat/[reportId]', params: { reportId: id } })
              }
            />
            <Button
              variant="outline"
              label={t('mobile:sos.sent.track')}
              onPress={() => router.push({ pathname: '/reports/[id]', params: { id } })}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}
