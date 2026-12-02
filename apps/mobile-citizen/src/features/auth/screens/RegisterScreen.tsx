import { Button } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../../components/Screen';
import { AuthHeader } from '../components/AuthHeader';
import { RegisterForm } from '../components/RegisterForm';

export function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen form>
      <AuthHeader
        title={t('mobile:auth.registerTitle')}
        subtitle={t('mobile:auth.registerSubtitle')}
      />
      <RegisterForm />
      <Button variant="outline" label={t('mobile:auth.goToLogin')} onPress={() => router.back()} />
    </Screen>
  );
}
