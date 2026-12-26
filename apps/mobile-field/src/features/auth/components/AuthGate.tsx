// Restores the stored session on launch and switches between the signed-in and signed-out route
// groups (Expo Router Stack.Protected). The splash screen stays up while the session is checked.
import { Button, FormMessage, useTokens } from '@istigaba/ui';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../../components/Screen';
import { auth } from '../../../lib/api';
import { useClearCacheOnSignOut } from '../../../lib/clearCacheOnSignOut';
import { useRealtime } from '../../../lib/realtime';

export function AuthGate({ onReady }: { onReady: () => void }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const retry = auth.useBootstrap();
  const status = auth.useSession((s) => s.status);
  // S6 P5 + S7 P7: live missions and notifications while signed in and in the foreground.
  useRealtime();
  useClearCacheOnSignOut();

  useEffect(() => {
    if (status !== 'booting') onReady();
  }, [status, onReady]);

  if (status === 'booting') return null;
  if (status === 'offline') {
    return (
      <Screen form>
        <FormMessage
          tone="danger"
          title={t('mobile:auth.offlineTitle')}
          message={t('mobile:auth.offlineBody')}
        />
        <Button label={t('common:retry')} onPress={retry} />
      </Screen>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: tokens.card },
        headerTintColor: tokens.foreground,
        contentStyle: { backgroundColor: tokens.background },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        {/* S7 P2: mission detail, with its own navy app bar. */}
        <Stack.Screen name="missions/[assignmentId]" />
        {/* S7 P4: field action report form. */}
        <Stack.Screen name="missions/[assignmentId]/action" />
        <Stack.Screen
          name="profile/edit"
          options={{ headerShown: true, title: t('mobile:profile.editTitle') }}
        />
        <Stack.Screen
          name="profile/password"
          options={{ headerShown: true, title: t('mobile:profile.passwordTitle') }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
