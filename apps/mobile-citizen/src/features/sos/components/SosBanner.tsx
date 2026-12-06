// Home "Emergency now" banner (FR-006, design 01). The whole card is one button that opens the SOS
// countdown screen; the countdown itself, the location and the send all belong to that screen.
//
// The length in the copy comes from the shared public settings query (Q2): a valid server value
// (3–30), otherwise 5 s, including while the request is pending or after it failed. Mounting the
// banner is also what prefetches the settings for the SOS screen. It never waits for them.
// Q3: the copy says "with your location when it is available" (FR-006 only tries to get one).
import { Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSosTimeout } from '../hooks/useSosTimeout';

/** A second tap while the SOS screen is opening does nothing (plan §B). */
export const SOS_OPEN_LOCK_MS = 1000;

export function SosBanner() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const seconds = useSosTimeout();
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (opening.current) clearTimeout(opening.current);
    },
    [],
  );

  const open = () => {
    if (opening.current) return;
    opening.current = setTimeout(() => {
      opening.current = null;
    }, SOS_OPEN_LOCK_MS);
    router.push('/sos');
  };

  const fg = tokens['sos-foreground'];
  const title = t('mobile:sos.home.title');
  const body = t('mobile:sos.home.body', { count: seconds });

  return (
    <Pressable
      testID="sos-banner"
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={`${body} ${t('mobile:sos.home.hint')}`}
      onPress={open}
      className="w-full flex-row items-center gap-3 rounded-2xl p-4"
      style={{ backgroundColor: tokens['sos-surface'] }}
    >
      <View className="flex-1 gap-1">
        <Text variant="title-lg" weight={700} className="text-start" style={{ color: fg }}>
          {title}
        </Text>
        <Text variant="body" className="text-start" style={{ color: fg }}>
          {body}
        </Text>
      </View>
      {/* 112 px with the 8 px halo, as measured on page 01. */}
      <View
        className="h-[112px] w-[112px] rounded-full p-2"
        style={{ backgroundColor: tokens['sos-button-ring'] }}
      >
        <View
          className="flex-1 items-center justify-center rounded-full"
          style={{ backgroundColor: tokens['sos-button-bg'] }}
        >
          <Text variant="sos-label" style={{ color: tokens['sos-button-fg'] }}>
            {t('mobile:sos.countdown.label')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
