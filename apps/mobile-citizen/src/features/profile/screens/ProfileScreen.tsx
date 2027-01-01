import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Text } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { Screen } from '../../../components/Screen';
import { auth } from '../../../lib/api';
import { useMessageText } from '../../../lib/messages';
import { LogoutButton } from '../components/LogoutButton';
import { PreferencesSection } from '../components/PreferencesSection';
import { IdentityStatus } from '../components/IdentityStatus';

/** Account screen (field design language): identity card, settings list, logout at the bottom. */
export function ProfileScreen() {
  const { t } = useTranslation();
  const text = useMessageText();
  const me = auth.useMe();

  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:profile.title')} />
      <Screen header>
        {me.data ? (
          <IdentityStatus key={me.data.id} user={me.data} />
        ) : me.error ? (
          <View className="gap-3">
            <FormMessage
              tone="danger"
              message={text(
                toFormErrors(me.error, 'other').form ?? { key: 'errors:unknown_error' },
              )}
            />
            <Button variant="outline" label={t('common:retry')} onPress={() => void me.refetch()} />
          </View>
        ) : (
          <Text className="text-start">{t('common:loading')}</Text>
        )}
        <PreferencesSection user={me.data} />
        <View className="flex-1" />
        <LogoutButton />
      </Screen>
    </View>
  );
}
