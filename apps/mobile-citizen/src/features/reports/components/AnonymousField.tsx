// FR-009: hide the reporter's identity from operators and field units. With a GPS point attached, a
// note says the point is sent as the incident location (Q3).
import { EyeOff, SwitchRow, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function AnonymousField({
  value,
  onChange,
  hasLocation,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  hasLocation: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <EyeOff size={22} color={tokens['text-secondary']} strokeWidth={2} />
        <View className="flex-1">
          <SwitchRow
            label={t('mobile:reports.form.anonymous')}
            description={t('mobile:reports.form.anonymousBody')}
            value={value}
            onValueChange={onChange}
            testID="anonymous-switch"
          />
        </View>
      </View>
      {value && hasLocation ? (
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t('mobile:reports.form.anonymousLocationNote')}
        </Text>
      ) : null}
    </View>
  );
}
