// Area alerts list (FR-012): newest first as the server returns them, 20 per page (owner Q12), the
// next page while `page * per_page < total`. Rows that break the contract are dropped and an alert
// that comes back on a shifted page is shown once. A body without the page shape is an error state.
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { areaAlertsApi, type AreaAlertsPage } from '../api/areaAlerts.api';
import { isAlertsPage, mergeAlertPages, nextAlertsPage } from '../format';
import { areaAlertsKeys } from './areaAlertsKeys';

export const AREA_ALERTS_PAGE_SIZE = 20;

/** Thrown for a 200 whose body is not `{ data: [], meta: { page, per_page, total } }`. */
export class UnexpectedAlertsBody extends Error {
  constructor() {
    super('Unexpected area alerts body');
    this.name = 'UnexpectedAlertsBody';
  }
}

export async function fetchAlertsPage(page: number, perPage: number): Promise<AreaAlertsPage> {
  const body: unknown = await areaAlertsApi.list({ page, per_page: perPage });
  if (!isAlertsPage(body)) throw new UnexpectedAlertsBody();
  return body;
}

export function useAreaAlerts() {
  const query = useInfiniteQuery({
    queryKey: areaAlertsKeys.list,
    queryFn: ({ pageParam }) => fetchAlertsPage(pageParam, AREA_ALERTS_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: nextAlertsPage,
  });
  const alerts = useMemo(() => mergeAlertPages(query.data?.pages ?? []), [query.data]);
  return { ...query, alerts };
}
