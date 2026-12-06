// Home header bell (FR-011, design 01; owner Q9: home header only, no notifications tab). A red
// count badge shows `meta.unread_count` when it is above 0, "9+" above 9 (owner Q10). The count is
// in the button's accessible name, so the badge itself is hidden from screen readers.
import { Bell, Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useUnreadCount } from '../hooks/useUnreadCount';

const BADGE_MAX = 9;

export function NotificationBell() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const count = useUnreadCount();
  const label =
    count === undefined
      ? t('mobile:notifications.title')
      : t('mobile:notifications.bell', { count });

  return (
    <Pressable
      testID="notification-bell"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push('/notifications')}
      hitSlop={4}
      className="h-11 w-11 items-center justify-center rounded-md border border-border bg-card"
    >
      <Bell size={22} color={tokens.foreground} strokeWidth={2} />
      {count !== undefined && count > 0 ? (
        <View
          testID="notification-badge"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          className="absolute -end-1.5 -top-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1"
        >
          <Text variant="micro" weight={700} style={{ color: tokens['destructive-foreground'] }}>
            {count > BADGE_MAX ? t('mobile:notifications.badgeMax') : String(count)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
