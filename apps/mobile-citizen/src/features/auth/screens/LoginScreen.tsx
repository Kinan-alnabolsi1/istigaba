import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AuthHeader, AuthLink } from '../components/AuthHeader';
import { LoginForm } from '../components/LoginForm';
import { SignOutNotice } from '../components/SignOutNotice';
export function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <AuthHeader title={t('mobile:auth.loginTitle')} subtitle={t('common:identity.signinIntro')}>
      <View className="gap-6 pt-8">
        <SignOutNotice />
        <LoginForm />
        <View className="border-t border-border pt-3">
          <AuthLink
            label={t('mobile:auth.goToRegister')}
            onPress={() => router.push('/register')}
          />
        </View>
      </View>
    </AuthHeader>
  );
}
