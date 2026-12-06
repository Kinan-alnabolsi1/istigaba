// Identity and severity note under the location panel (design 06): SOS is never anonymous (FR-009)
// and always critical (D-11).
import { Info, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function SosNote() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const fg = tokens['sos-foreground'];
  return (
    <View className="w-full flex-row items-start gap-2.5 px-1">
      <View className="pt-0.5">
        <Info size={18} color={fg} strokeWidth={2} />
      </View>
      <Text variant="body" className="flex-1 text-start" style={{ color: fg }}>
        {t('mobile:sos.countdown.note')}
      </Text>
    </View>
  );
}
