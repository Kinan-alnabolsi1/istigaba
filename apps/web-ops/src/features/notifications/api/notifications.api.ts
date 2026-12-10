// The dispatcher's own notification centre (FR-011, S6-D17) as server state. Live delivery invalidates
// these queries (features/realtime); this REST list is the source of truth.
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type AppNotification = Schema<'Notification'>;

export const NOTIFICATIONS_KEY = ['me', 'notifications'] as const;

export function useMyNotifications(enabled = true) {
  return useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'list'],
    enabled,
    queryFn: () => api.request('get', '/me/notifications', { query: { per_page: 20 } }),
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      api.request('post', '/me/notifications/{notificationId}/read', { path: { notificationId } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request('post', '/me/notifications/read-all'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}
