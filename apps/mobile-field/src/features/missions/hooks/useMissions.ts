// Active missions of the unit (FR-031). Server data stays in TanStack Query. No polling: the list
// refetches on tab focus, app foreground (foregroundRefetch) and pull-to-refresh until realtime
// (P7, blocked by Track A RT-G1..G3).
import { useInfiniteQuery } from '@tanstack/react-query';
import { missionsApi, type MissionPage } from '../api/missions.api';

export const PAGE_SIZE = 20;

export const missionsKeys = {
  all: ['missions'] as const,
  active: ['missions', 'list', { active: true }] as const,
};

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
