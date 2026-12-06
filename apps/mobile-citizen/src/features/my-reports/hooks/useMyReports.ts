import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { myReportsApi, type ReportPage, type ReportStatus } from '../api/myReports.api';
import { OPEN_STATUSES } from '../format';

export type ReportFilter = 'all' | 'open' | 'closed';

export const PAGE_SIZE = 20;

const FILTER_STATUS: Record<ReportFilter, ReportStatus[] | undefined> = {
  all: undefined,
  open: OPEN_STATUSES,
  closed: ['closed'],
};

/** Everything here sits under ['my-reports'], which a new report invalidates (reports feature). */
export const myReportsKeys = {
  list: (filter: ReportFilter) => ['my-reports', 'list', filter] as const,
  active: ['my-reports', 'active'] as const,
  detail: (id: string) => ['my-reports', 'detail', id] as const,
};

function nextPage(last: ReportPage): number | undefined {
  const { page, per_page, total } = last.meta;
  return page * per_page < total ? page + 1 : undefined;
}

/** Newest first, PAGE_SIZE per page; the next page loads on scroll. */
export function useMyReports(filter: ReportFilter) {
  const status = FILTER_STATUS[filter];
  return useInfiniteQuery({
    queryKey: myReportsKeys.list(filter),
    queryFn: ({ pageParam }) =>
      myReportsApi.list({
        ...(status ? { status } : {}),
        sort: '-created_at',
        page: pageParam,
        per_page: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

/** The newest report that is not closed (home "Your active report"), or null. */
export function useActiveReport() {
  return useQuery({
    queryKey: myReportsKeys.active,
    queryFn: async () => {
      const result = await myReportsApi.list({
        status: OPEN_STATUSES,
        sort: '-created_at',
        page: 1,
        per_page: 1,
      });
      return result.data[0] ?? null;
    },
  });
}

/** `staleTime` lets a screen use a report just written to the cache without fetching it again. */
export function useMyReport(id: string | undefined, { staleTime }: { staleTime?: number } = {}) {
  return useQuery({
    queryKey: myReportsKeys.detail(id ?? ''),
    queryFn: () => myReportsApi.get(id ?? ''),
    enabled: Boolean(id),
    ...(staleTime !== undefined ? { staleTime } : {}),
    // A report that is not the caller's stays "not found"; retrying will not change that.
    retry: (count, error) => (error as { status?: number }).status !== 404 && count < 1,
  });
}
