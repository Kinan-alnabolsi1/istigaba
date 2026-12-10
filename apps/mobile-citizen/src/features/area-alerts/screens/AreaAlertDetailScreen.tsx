// Area alert detail (FR-012; no design, needs review). Only what `AreaAlert` carries: title,
// hazard description, time and the affected radius (owner Q7: no map, no coordinates, no external
// maps link; Q8: no distance). The D-16 note says why the citizen received it. Opening it marks the
// alert's unread notification read once (owner Q3), silently.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { BackHeader } from '../../../components/BackHeader';
import { useMessageText } from '../../../lib/messages';
import { useReportDates } from '../../my-reports';
import { textDirection } from '../../notifications';
import { AreaAlertIcon } from '../components/AreaAlertIcon';
import { useAreaAlert } from '../hooks/useAreaAlert';
import { useMarkAlertNotificationRead } from '../hooks/useMarkAlertNotificationRead';
import { useRadiusText } from '../hooks/useRadiusText';

export function AreaAlertDetailScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const params = useLocalSearchParams<{ alertId?: string | string[] }>();
  const alertId = typeof params.alertId === 'string' ? params.alertId : undefined;
  const { alert, status, error, retry } = useAreaAlert(alertId);
  const { date, time } = useReportDates();
  const radiusText = useRadiusText();
  const markRead = useMarkAlertNotificationRead();

  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'found' || !alert || marked.current === alert.id) return;
    marked.current = alert.id;
    void markRead(alert.id);
  }, [status, alert, markRead]);

  const backToList = () => (router.canGoBack() ? router.back() : router.dismissTo('/alerts'));

  let body;
  if (status === 'found' && alert) {
    const radius = radiusText(alert.radius_m);
    body = (
      <View testID="area-alert-detail" className="gap-4">
        <View className="flex-row items-start gap-3">
          <AreaAlertIcon size="lg" />
          <View className="flex-1 gap-1">
            <Text variant="caption" className="text-start" style={{ color: tokens['danger-text'] }}>
              {t('mobile:areaAlerts.kind')}
            </Text>
            <Text
              variant="title-md"
              weight={700}
              selectable
              className="text-start"
              style={{ writingDirection: textDirection(alert.title) }}
            >
              {alert.title}
            </Text>
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['text-secondary'] }}
            >
              {t('mobile:areaAlerts.sentAt', {
                time: `${date(alert.created_at)} ${time(alert.created_at)}`,
              })}
            </Text>
          </View>
        </View>
        <Text
          variant="body-lg"
          selectable
          className="text-start"
          style={{ writingDirection: textDirection(alert.hazard_description) }}
        >
          {alert.hazard_description}
        </Text>
        {radius ? (
          <Text testID="area-alert-radius" variant="body" className="text-start">
            {t('mobile:areaAlerts.radius', { radius })}
          </Text>
        ) : null}
        <FormMessage tone="info" message={t('mobile:areaAlerts.whyNote')} />
      </View>
    );
  } else if (status === 'loading') {
    body = (
      <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  } else if (status === 'error') {
    body = (
      <View testID="area-alert-error" className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:areaAlerts.loadError')}
          message={text(toFormErrors(error, 'other').form ?? { key: 'errors:unknown_error' })}
        />
        <Button variant="outline" label={t('common:retry')} onPress={retry} />
      </View>
    );
  } else {
    body = (
      <View testID="area-alert-not-found" className="gap-3">
        <FormMessage tone="info" message={t('mobile:areaAlerts.notFound')} />
        <Button variant="outline" label={t('mobile:areaAlerts.backToList')} onPress={backToList} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <BackHeader title={t('mobile:areaAlerts.detailTitle')} onBack={backToList} />
      <ScrollView contentContainerClassName="grow gap-4 p-4">{body}</ScrollView>
    </View>
  );
}
