// Callout above the alerts list (owner Q6; no design, needs review). It never hides the list: alerts
// already delivered stay visible whatever the consent. In this order (plan §4.2):
// consent off → "Turn on"; permission not given → explanation + "Allow" (the system prompt opens
// only after this tap); permission blocked → explanation + "Open settings"; ready → nothing.
import { Button, FormMessage } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import { useLocationReadiness } from '../hooks/useLocationReadiness';

export function LocationReadinessCallout() {
  const { t } = useTranslation();
  const text = useMessageText();
  const readiness = useLocationReadiness();

  if (readiness.state === 'consent_off') {
    return (
      <View testID="readiness-consent-off" className="gap-2">
        <FormMessage tone="info" message={t('mobile:areaAlerts.consentOff')} />
        {readiness.consentError ? (
          <FormMessage tone="danger" message={text(readiness.consentError)} />
        ) : null}
        <Button
          variant="outline"
          label={t('mobile:areaAlerts.turnOn')}
          loading={readiness.enablingConsent}
          onPress={readiness.enableConsent}
        />
      </View>
    );
  }
  if (readiness.state === 'permission_needed') {
    return (
      <View testID="readiness-permission-needed" className="gap-2">
        <FormMessage tone="info" message={t('mobile:areaAlerts.permissionNeeded')} />
        <Button
          variant="outline"
          label={t('mobile:areaAlerts.allow')}
          loading={readiness.requesting}
          onPress={() => void readiness.requestPermission()}
        />
      </View>
    );
  }
  if (readiness.state === 'permission_blocked') {
    return (
      <View testID="readiness-permission-blocked" className="gap-2">
        <FormMessage
          tone="info"
          title={t('mobile:areaAlerts.permissionBlocked')}
          message={t('mobile:areaAlerts.permissionNeeded')}
        />
        <Button
          variant="outline"
          label={t('mobile:permissions.openSettings')}
          onPress={readiness.openSettings}
        />
      </View>
    );
  }
  return null;
}
