// Unread notification count for the home bell (FR-011, design 01). One small request
// (`per_page=1`) read from `meta.unread_count`. It sits under ['notifications'], so every mark read
// and mark all read (useNotifications) refetches it.
import { useQuery } from '@tanstack/react-query';
import { notificationsApi } from '../api/notifications.api';
import { notificationsKeys } from './useNotifications';

export const unreadKey = [...notificationsKeys.all, 'unread'] as const;

/**
 * The count, or `undefined` while loading, after a failure or when the server leaves out
 * `meta.unread_count` (optional in PageMeta, Track A N-G2). The app never guesses a count.
 */
export function useUnreadCount(): number | undefined {
  const query = useQuery({
    queryKey: unreadKey,
    queryFn: () => notificationsApi.list({ per_page: 1 }),
    select: (page) => page.meta.unread_count,
  });
  if (query.isError) return undefined;
  return typeof query.data === 'number' ? query.data : undefined;
}
