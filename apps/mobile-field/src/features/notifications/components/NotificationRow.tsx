// One notification (design 10): type icon, bold title, body, time and the unread dot on the end
// side. Unread rows sit on `surface-raised`, read rows on the page background, and the row's
// accessible name says "unread", so unread is never shown by colour alone (owner Q10).
// Title and body are server text, shown exactly as returned in their own direction (owner Q8).
// Only `title`, `body`, `created_at`, `type` and `is_read` are read: any other payload field is never
// drawn or announced (H1, NFR-013).
import { Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { Notification } from '../api/notifications.api';
import { useDayTime } from '../../../lib/useDayTime';
import { textDirection } from '../../../lib/textDirection';
import { NotificationIcon } from './NotificationIcon';

export function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const dayTime = useDayTime();
  const { id, type, title, body, is_read: read, created_at: createdAt } = notification;
  const hasBody = Boolean(body?.trim());
  const when = dayTime(createdAt);
  const separator = lang === 'ar' ? '، ' : ', ';
  const label = [title, hasBody ? body : null, when, read ? null : t('mobile:notifications.unread')]
    .filter(Boolean)
    .join(separator);

  return (
    <Pressable
      testID={`notification-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-row items-start gap-3 border-b border-border px-4 py-4"
      style={{ backgroundColor: read ? tokens.background : tokens['surface-raised'] }}
    >
      <NotificationIcon type={type} />
      <View className="flex-1 gap-1">
        <Text
          variant="title-sm"
          weight={700}
          className="text-start"
          style={{ writingDirection: textDirection(title) }}
        >
          {title}
        </Text>
        {hasBody && body ? (
          <Text
            variant="body"
            numberOfLines={3}
            className="text-start"
            style={{ color: tokens['text-secondary'], writingDirection: textDirection(body) }}
          >
            {body}
          </Text>
        ) : null}
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {when}
        </Text>
      </View>
      {read ? (
        <View className="w-2.5" />
      ) : (
        <View
          testID={`unread-dot-${id}`}
          className="mt-2 h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: tokens.link }}
        />
      )}
    </Pressable>
  );
}
