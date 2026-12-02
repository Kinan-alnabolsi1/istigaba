import { Button, LogOut } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { auth } from '../../../lib/api';

/** FR-003: confirms, then revokes the refresh token and clears the local session. */
export function LogoutButton() {
  const { t } = useTranslation();
  const logout = auth.useLogout();

  const confirm = () =>
    Alert.alert(t('mobile:profile.logoutConfirmTitle'), t('mobile:profile.logoutConfirmBody'), [
      { text: t('mobile:profile.cancel'), style: 'cancel' },
      { text: t('mobile:profile.logout'), style: 'destructive', onPress: () => logout.mutate() },
    ]);

  return (
    <Button
      variant="outline-destructive"
      icon={LogOut}
      label={t('mobile:profile.logout')}
      onPress={confirm}
      loading={logout.isPending}
    />
  );
}
