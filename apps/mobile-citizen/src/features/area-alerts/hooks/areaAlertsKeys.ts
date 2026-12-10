// Query keys of the area alerts feature. The badge sits under ['notifications'] so every existing
// notification mark read / mark all read (which invalidates ['notifications']) refreshes it too.
export const areaAlertsKeys = {
  all: ['area-alerts'] as const,
  /** The infinite list (page size 20, owner Q12). */
  list: ['area-alerts', 'list'] as const,
  /** Owner Q5: one page-1 lookup (per_page 100) for a detail that is not in the loaded list. */
  lookup: ['area-alerts', 'lookup'] as const,
  /** Owner Q2: unread `geographic_alert` notifications, read from `meta.total`. */
  badge: ['notifications', 'area-alerts-unread'] as const,
};
