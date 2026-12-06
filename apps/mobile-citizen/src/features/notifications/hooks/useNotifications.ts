// Notification list and its two mutations (FR-011). Server data stays in TanStack Query; the marks
// are optimistic, rolled back on error and followed by a refetch of everything under
// ['notifications'] (the list now, the unread count from S6 P2).
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  notificationsApi,
  type Notification,
  type NotificationPage,
} from '../api/notifications.api';

export const PAGE_SIZE = 20;

export const notificationsKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
};

type Pages = InfiniteData<NotificationPage>;

function nextPage(last: NotificationPage): number | undefined {
  const { page, per_page, total } = last.meta;
  return page * per_page < total ? page + 1 : undefined;
}

/** Newest first, PAGE_SIZE per page; the next page loads on scroll. */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notificationsKeys.list,
    queryFn: ({ pageParam }) => notificationsApi.list({ page: pageParam, per_page: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

/** Unread count from the first page (`meta.unread_count`), else from the loaded rows. */
export function unreadCount(data: Pages | undefined): number {
  const fromMeta = data?.pages[0]?.meta.unread_count;
  if (typeof fromMeta === 'number') return fromMeta;
  return data?.pages.reduce((sum, p) => sum + p.data.filter((n) => !n.is_read).length, 0) ?? 0;
}

/** Marks rows read in the cached pages and lowers `meta.unread_count` by the rows changed. */
function markInCache(data: Pages | undefined, isTarget: (n: Notification) => boolean) {
  if (!data) return data;
  let changed = 0;
  const pages = data.pages.map((p) => ({
    ...p,
    data: p.data.map((n) => {
      if (n.is_read || !isTarget(n)) return n;
      changed += 1;
      return { ...n, is_read: true };
    }),
  }));
  const [first, ...rest] = pages;
  if (first && typeof first.meta.unread_count === 'number') {
    const unread = Math.max(0, first.meta.unread_count - changed);
    return {
      ...data,
      pages: [{ ...first, meta: { ...first.meta, unread_count: unread } }, ...rest],
    };
  }
  return { ...data, pages };
}

function useOptimisticMark<TVariables>(
  mutationFn: (variables: TVariables) => Promise<void>,
  isTarget: (variables: TVariables) => (n: Notification) => boolean,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (variables: TVariables) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.list });
      const previous = queryClient.getQueryData<Pages>(notificationsKeys.list);
      queryClient.setQueryData<Pages>(notificationsKeys.list, (data) =>
        markInCache(data, isTarget(variables)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      // A 404 means the notification is gone (retention); the refetch below removes it.
      if (context?.previous) queryClient.setQueryData(notificationsKeys.list, context.previous);
    },
    // Not awaited: the mutation settles (and shows its error) without waiting for the refetch.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
    },
  });
}

/** POST /me/notifications/{id}/read. A failure never blocks opening the report. */
export function useMarkRead() {
  return useOptimisticMark(
    (notification: Notification) => notificationsApi.markRead(notification.id),
    (notification) => (n) => n.id === notification.id,
  );
}

/** POST /me/notifications/read-all. */
export function useMarkAllRead() {
  return useOptimisticMark(
    () => notificationsApi.markAllRead(),
    () => () => true,
  );
}
