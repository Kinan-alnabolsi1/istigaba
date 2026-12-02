import { Info, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Screen } from '../../../components/Screen';
import { AuthHeader } from '../components/AuthHeader';
import { LoginForm } from '../components/LoginForm';
import { SignOutNotice } from '../components/SignOutNotice';

/** Field accounts are created by the administrator (D-07): there is no self-registration. */
export function LoginScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <Screen form>
      <AuthHeader title={t('mobile:auth.loginTitle')} />
      <SignOutNotice />
      <LoginForm />
      <View className="flex-row gap-2">
        <Info size={18} color={tokens['text-secondary']} />
        <Text
          variant="caption"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {t('mobile:auth.adminCreatedAccounts')}
        </Text>
      </View>
    </Screen>
  );
}
