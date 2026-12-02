// Auth header (field design language): language switch, logo tile, wordmark, app badge, title.
import { Badge, Logo, Text, User, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { LanguageToggle } from '../../../components/LanguageToggle';

export function AuthHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="gap-6">
      <View className="items-end">
        <LanguageToggle />
      </View>
      <View className="gap-3">
        <Logo />
        <Text variant="brand-wordmark" className="text-start">
          {t('common:appName')}
        </Text>
        <Badge icon={User} label={t('apps:citizen')} />
      </View>
      <View className="gap-2">
        <Text variant="headline" accessibilityRole="header" className="text-start">
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
