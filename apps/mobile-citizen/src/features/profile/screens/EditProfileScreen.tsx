import { Text } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../../components/Screen';
import { auth } from '../../../lib/api';
import { EditProfileForm } from '../components/EditProfileForm';

export function EditProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const me = auth.useMe();
  return (
    <Screen form header>
      {me.data ? (
        <EditProfileForm user={me.data} onSaved={() => router.back()} />
      ) : (
        <Text className="text-start">{t('common:loading')}</Text>
      )}
    </Screen>
  );
}
