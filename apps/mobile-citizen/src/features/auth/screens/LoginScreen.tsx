import { Button } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../../components/Screen';
import { AuthHeader } from '../components/AuthHeader';
import { LoginForm } from '../components/LoginForm';
import { SignOutNotice } from '../components/SignOutNotice';

export function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen form>
      <AuthHeader title={t('mobile:auth.loginTitle')} subtitle={t('mobile:auth.loginSubtitle')} />
      <SignOutNotice />
      <LoginForm />
      <Button
        variant="outline"
        label={t('mobile:auth.goToRegister')}
        onPress={() => router.push('/register')}
      />
    </Screen>
  );
}
