// Login header from the field design: language switch, logo tile, wordmark, app badge and title.
import { Badge, Logo, Shield, Text } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { LanguageToggle } from '../../../components/LanguageToggle';

export function AuthHeader({ title }: { title: string }) {
  const { t } = useTranslation();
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
        <Badge icon={Shield} label={t('mobile:auth.fieldAppBadge')} />
      </View>
      <Text variant="headline" accessibilityRole="header" className="text-start">
        {title}
      </Text>
    </View>
  );
}
