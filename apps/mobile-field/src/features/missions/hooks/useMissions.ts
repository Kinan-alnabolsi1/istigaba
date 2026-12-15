// Missions of the unit (FR-031): Active (`active=true`) and History (`active=false`, TB-S7-3), each
// on its own query key; never one list filtered on the client. The server orders both (S7-G3):
// Active by severity then oldest assignment, History newest first. Server data stays in TanStack
// Query. No polling: the lists refetch on realtime hints (`['missions']` prefix), tab focus, app
// foreground (foregroundRefetch) and pull-to-refresh.
import { isApiError } from '@istigaba/api-client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { missionsApi, type MissionPage } from '../api/missions.api';

export const PAGE_SIZE = 20;

export const missionsKeys = {
  all: ['missions'] as const,
  lists: ['missions', 'list'] as const,
  active: ['missions', 'list', { active: true }] as const,
  history: ['missions', 'list', { active: false }] as const,
  detail: (assignmentId: string) => ['missions', 'detail', assignmentId] as const,
};

/**
 * One mission of the unit (FR-031). Kept in the TanStack cache only (never persisted, H1). A 404
 * (another unit's assignment, or gone) is final and not retried; other failures retry once (the app
 * default). Refetches when the app returns to the foreground; no polling until realtime (P7).
 */
export function useMission(assignmentId: string | undefined) {
  return useQuery({
    queryKey: missionsKeys.detail(assignmentId ?? ''),
    queryFn: () => missionsApi.get(assignmentId ?? ''),
    enabled: Boolean(assignmentId),
    retry: (failures, error) => !(isApiError(error) && error.status === 404) && failures < 1,
  });
}

function nextPage(last: MissionPage): number | undefined {
  const { page, per_page, total } = last.meta;
  return page * per_page < total ? page + 1 : undefined;
}

/** Active assignments, PAGE_SIZE per page; the next page loads on scroll. */
export function useActiveMissions() {
  return useInfiniteQuery({
    queryKey: missionsKeys.active,
    queryFn: ({ pageParam }) =>
      missionsApi.list({ active: true, page: pageParam, per_page: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

/**
 * History (TB-S7-3): the unit's `mission_completed` and `cancelled` assignments, newest first,
 * PAGE_SIZE per page. `enabled` stays false until the History tab is first opened.
 */
export function useHistoryMissions(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: missionsKeys.history,
    queryFn: ({ pageParam }) =>
      missionsApi.list({ active: false, page: pageParam, per_page: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
  });
}
