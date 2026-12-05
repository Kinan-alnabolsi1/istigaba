// FR-009: shown to the owner of an anonymous report (design 04: dark pill with an eye-off icon).
import { EyeOff, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function IdentityHiddenBadge() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="h-[26px] flex-row items-center gap-1.5 self-start rounded-full bg-primary px-2.5">
      <EyeOff size={14} color={tokens['primary-foreground']} strokeWidth={2.25} />
      <Text
        variant="caption"
        weight={700}
        numberOfLines={1}
        style={{ color: tokens['primary-foreground'] }}
      >
        {t('mobile:reports.list.identityHidden')}
      </Text>
    </View>
  );
}
