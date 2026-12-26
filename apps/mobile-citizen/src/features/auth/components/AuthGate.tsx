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
  // S6 P4: live updates while signed in and in the foreground (connects and disconnects by itself).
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
        <Stack.Screen
          name="profile/edit"
          options={{ headerShown: true, title: t('mobile:profile.editTitle') }}
        />
        <Stack.Screen
          name="profile/password"
          options={{ headerShown: true, title: t('mobile:profile.passwordTitle') }}
        />
        <Stack.Screen name="reports/new" />
        <Stack.Screen name="reports/[id]" />
        {/* S5: full-screen SOS countdown; leaving it (Back, gesture, sign-out) cancels it. */}
        <Stack.Screen name="sos/index" options={{ animation: 'fade' }} />
        {/* S5 P3: replaces the countdown after a send, so Back never returns to it. */}
        <Stack.Screen name="sos/sent/[id]" />
        {/* S6: notification centre (FR-011); opened from the home bell in S6 P2. */}
        <Stack.Screen name="notifications" />
        {/* S8 P1: AI assistant (FR-013); opened from the home card. */}
        <Stack.Screen name="ai-draft/index" />
        {/* S8 P3: voice message (FR-014); opened from the assistant mic button. */}
        <Stack.Screen name="ai-draft/voice" />
        {/* S8 P4: draft review (FR-016, FR-017). No iOS swipe: leaving asks "Discard draft?" first. */}
        <Stack.Screen name="ai-draft/[draftId]" options={{ gestureEnabled: false }} />
        {/* S9 P2: chat with the operations room (FR-025); opened from tracking and SOS sent. */}
        <Stack.Screen name="chat/[reportId]" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
