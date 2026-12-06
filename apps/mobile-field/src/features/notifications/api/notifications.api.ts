// In-app notifications of the signed-in field unit representative (openapi.yaml:
// listMyNotifications, markNotificationRead, markAllNotificationsRead; x-required-roles include
// Field Unit Representative). Both marks answer 204 (no body).
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type Notification = Schema<'Notification'>;
export type NotificationType = Schema<'NotificationType'>;
export type ListMyNotificationsQuery = NonNullable<
  operations['listMyNotifications']['parameters']['query']
>;

export interface NotificationPage {
  data: Notification[];
  /** `unread_count` is sent on notification lists (optional in `PageMeta`, Track A N-G2). */
  meta: Schema<'PageMeta'>;
}

export const notificationsApi = {
  /** Newest first (server order). */
  list(query: ListMyNotificationsQuery): Promise<NotificationPage> {
    return api.request('get', '/me/notifications', { query });
  },

  /** 404 when the notification is not the caller's (or no longer exists). */
  markRead(notificationId: string): Promise<void> {
    return api.request('post', '/me/notifications/{notificationId}/read', {
      path: { notificationId },
    });
  },

  markAllRead(): Promise<void> {
    return api.request('post', '/me/notifications/read-all');
  },
};
