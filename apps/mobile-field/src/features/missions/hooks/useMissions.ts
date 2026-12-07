// Active missions of the unit (FR-031). Server data stays in TanStack Query. No polling: the list
// refetches on tab focus, app foreground (foregroundRefetch) and pull-to-refresh until realtime
// (P7, blocked by Track A RT-G1..G3).
import { isApiError } from '@istigaba/api-client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { missionsApi, type MissionPage } from '../api/missions.api';

export const PAGE_SIZE = 20;

export const missionsKeys = {
  all: ['missions'] as const,
  lists: ['missions', 'list'] as const,
  active: ['missions', 'list', { active: true }] as const,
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
