// Area alerts of the signed-in citizen (FR-012; openapi.yaml listMyAreaAlerts) and the two notification
// calls S10 needs for the home badge (owner Q2) and for marking an opened alert read (owner Q3).
// `listMyAreaAlerts` takes only `page` and `per_page` (no filter, sort or `after_id`), so nothing
// else is ever sent. The notification calls go to the endpoints through the shared client, never
// through the notifications feature's internals (feature boundary).
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type AreaAlert = Schema<'AreaAlert'>;
export type ListMyAreaAlertsQuery = NonNullable<
  operations['listMyAreaAlerts']['parameters']['query']
>;

export interface AreaAlertsPage {
  data: AreaAlert[];
  meta: Schema<'PageMeta'>;
}

export interface AlertNotificationsPage {
  data: Schema<'Notification'>[];
  meta: Schema<'PageMeta'>;
}

/** Copies only the contract's two query keys, so no other key can reach the request. */
function pageQuery({ page, per_page }: ListMyAreaAlertsQuery): ListMyAreaAlertsQuery {
  return {
    ...(page === undefined ? {} : { page }),
    ...(per_page === undefined ? {} : { per_page }),
  };
}

export const areaAlertsApi = {
  /** GET /me/area-alerts: newest first (server order), only alerts the caller was notified of. */
  list(query: ListMyAreaAlertsQuery): Promise<AreaAlertsPage> {
    return api.request('get', '/me/area-alerts', { query: pageQuery(query) });
  },

  /** GET /me/notifications?type=geographic_alert&is_read=false: unread area alert notifications. */
  unreadAlertNotifications(perPage: number): Promise<AlertNotificationsPage> {
    return api.request('get', '/me/notifications', {
      query: { type: 'geographic_alert', is_read: false, per_page: perPage },
    });
  },

  /** POST /me/notifications/{id}/read (204). */
  markNotificationRead(notificationId: string): Promise<void> {
    return api.request('post', '/me/notifications/{notificationId}/read', {
      path: { notificationId },
    });
  },
};
